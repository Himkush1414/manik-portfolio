// Google Analytics 4: the one place the Google tag is loaded and every custom
// event is sent. Imported once per live page (/, /about, /games).
//
//  - Production domain only: on localhost, Vercel previews and any other host
//    the tag is never requested and every call below is a no-op.
//  - Top-level page only: Home preloads /about/ in a hidden iframe, which would
//    otherwise report an About visit on every Home load. Inside a frame no tag
//    is loaded; events are handed to the parent page's tag instead.
//  - Events carry fixed labels only. Never pass anything a visitor typed, or an
//    email address / phone number.
//
// The file name is deliberately neutral: ad blockers block chunks called
// "analytics", and a blocked static import would stop the whole page's script.
import type { ViewId } from './view-colors';

const GA_ID = 'G-MEGQKNGT43';
const PROD_HOST = 'manik-portfolio-chi.vercel.app';

type EventMap = {
  resume_click: Record<string, never>;
  contact_click: { method: 'email' | 'book_call' | 'copy_email' | 'project_form' | 'contact_page' };
  // Not sent anywhere yet: the contact form has no backend (main.tsx only
  // validates it), so there is no successful submit to report. Call this from
  // the success branch of the real request once there is one.
  contact_form_success: Record<string, never>;
  project_click: { project_name: string; link_type: 'live' | 'github' };
  social_click: { platform: 'linkedin' | 'github' | 'instagram' };
};

type Gtag = (...args: unknown[]) => void;
type TagWindow = Window & { dataLayer?: unknown[]; gtag?: Gtag };

const framed = window.self !== window.top;

function loadTag() {
  const w = window as TagWindow;
  if (framed || w.gtag || location.hostname !== PROD_HOST) return;
  const dataLayer = (w.dataLayer = w.dataLayer || []);
  // gtag.js only understands the `arguments` object, not a plain array
  w.gtag = function () {
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  };
  w.gtag('js', new Date());
  w.gtag('config', GA_ID); // sends the first page_view itself
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(s);
}

function send(...args: unknown[]) {
  try {
    // a cross-origin parent throws on property access: caught, nothing is sent
    ((framed ? window.parent : window) as TagWindow).gtag?.(...args);
  } catch {
    // analytics must never break the page
  }
}

export function track<K extends keyof EventMap>(name: K, params: EventMap[K]) {
  send('event', name, params);
}

// ---- in-page views ----
// Home / Projects / Skills / Contact / About / Legal are swapped inside one
// document with no URL or history change (lv6-transition.ts), so Enhanced
// Measurement can't see them. Each swap is reported as a page_view here.
const VIEW_PAGE: Record<ViewId, { path: string; title: string }> = {
  home: { path: '/', title: document.title },
  about: { path: '/about', title: 'About Manik Rana · Independent Developer in India' },
  projects: { path: '/#projects', title: 'Projects · Manik Rana' },
  skills: { path: '/#skills', title: 'Skills & Fun · Manik Rana' },
  contact: { path: '/#contact', title: 'Contact · Manik Rana' },
  legal: { path: '/#privacy', title: 'Privacy & Terms · Manik Rana' },
};

export function setViewTitle(view: ViewId) {
  document.title = VIEW_PAGE[view].title;
}

export function trackView(view: ViewId) {
  const page = { page_location: location.origin + VIEW_PAGE[view].path, page_title: VIEW_PAGE[view].title };
  send('set', page); // later events (clicks, scroll) belong to this view too
  send('event', 'page_view', page);
}

// ---- link clicks ----
// One delegated listener, so links React renders later are covered as well.
const SOCIAL: [RegExp, EventMap['social_click']['platform']][] = [
  [/^https:\/\/(www\.)?linkedin\.com\/in\//, 'linkedin'],
  [/^https:\/\/github\.com\/[^/]+\/?$/, 'github'], // a profile, not a repository
  [/^https:\/\/(www\.)?instagram\.com\//, 'instagram'],
];

function onClick(e: MouseEvent) {
  if (e.type === 'auxclick' && e.button !== 1) return; // middle click only
  const el = (e.target as Element | null)?.closest?.<HTMLElement>('a[href], [data-contact-method]');
  if (!el) return;

  const method = el.dataset.contactMethod as EventMap['contact_click']['method'] | undefined;
  if (method) return track('contact_click', { method });

  const href = el.getAttribute('href') || '';
  if ('resume' in el.dataset) return track('resume_click', {});
  if (href.startsWith('mailto:')) {
    // prevented = a script sends this click to the Contact view instead, and
    // lv6-transition.ts reports that one
    if (!e.defaultPrevented) track('contact_click', { method: 'email' });
    return;
  }
  // from /games or a standalone /about; inside Home it goes through goTo()
  if (href === '/#contact') {
    if (!framed) track('contact_click', { method: 'contact_page' });
    return;
  }
  const project = el.dataset.project || el.closest('.lv7-row')?.querySelector('.lv7-row__name')?.textContent?.trim();
  if (project) {
    return track('project_click', { project_name: project, link_type: href.startsWith('https://github.com/') ? 'github' : 'live' });
  }
  const social = SOCIAL.find(([re]) => re.test(href));
  if (social) track('social_click', { platform: social[1] });
}

loadTag();
document.addEventListener('click', onClick);
document.addEventListener('auxclick', onClick);
