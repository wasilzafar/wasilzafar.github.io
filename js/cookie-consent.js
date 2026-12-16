// Shared consent UI and, on tagged pages, the Consent Mode v2 bootstrap.
(function () {
    'use strict';

    const script = document.currentScript;
    const containerId = script.dataset.gtmId;
    const hasContainer = /^GTM-[A-Z0-9]+$/.test(containerId || '');
    const cookieName = 'cookieConsent';

    function readPreferences() {
        try {
            const entry = document.cookie.split(';').map(value => value.trim())
                .find(value => value.startsWith(cookieName + '='));
            if (!entry) return null;
            const saved = JSON.parse(decodeURIComponent(entry.slice(cookieName.length + 1)));
            if (saved && typeof saved.analytics === 'boolean' && typeof saved.marketing === 'boolean') {
                return saved;
            }
        } catch {
            // Unreadable cookies are treated as no decision.
        }
        return null;
    }

    function googleConsent(preferences) {
        const ads = preferences.marketing ? 'granted' : 'denied';
        return {
            analytics_storage: preferences.analytics ? 'granted' : 'denied',
            ad_storage: ads,
            ad_user_data: ads,
            ad_personalization: ads
        };
    }

    function pageAnalytics() {
        const path = location.pathname.replace(/\/index\.html$/, '/').replace(/\/$/, '') || '/';
        const [, root, section, ...segments] = path.split('/');
        const filename = segments.at(-1) || '';
        const category = document.head.querySelector('meta[name="site-content-category"]')
            || document.head.querySelector('meta[property="article:section"]');
        const categoryId = category?.content.trim().toLowerCase()
            .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'other';

        let contentGroup = 'site';
        let pageType = 'utility';
        let seriesId;

        if (path === '/') {
            contentGroup = 'homepage';
            pageType = 'homepage';
        } else if (root === 'pages' && section === 'categories') {
            contentGroup = filename.replace(/\.html$/, '') || 'other';
            pageType = 'category_listing';
        } else if (root === 'pages' && section === 'series' && segments[0]) {
            seriesId = segments[0];
            contentGroup = categoryId;
            pageType = segments.length === 1 ? 'series_hub'
                : filename === 'assessment.html' ? 'series_assessment' : 'series_article';
        } else if (root === 'pages' && section === 'exams') {
            contentGroup = 'academics';
            if (!segments.length) pageType = 'exam_directory';
            else if (!filename.endsWith('.html')) pageType = 'exam_hub';
            else pageType = /(?:^|[-_])(?:practice|mock|assessment)(?:[-_.]|$)/.test(filename)
                ? 'exam_practice' : 'exam_guide';
        } else if (root === 'pages' && section === 'paths') {
            contentGroup = 'learning-paths';
            pageType = segments.length ? 'learning_path' : 'learning_path_index';
        } else if (/^\/pages\/\d{4}\/\d{2}\//.test(path)) {
            contentGroup = categoryId;
            pageType = 'standalone_article';
        } else if (path === '/pages/contact.html') {
            pageType = 'contact';
        } else if (path === '/privacy-policy.html' || path === '/disclaimer.html') {
            pageType = 'legal';
        }

        const pageTypeOverride = document.head.querySelector('meta[name="site-page-type"]');
        const metadata = {
            content_group: contentGroup,
            page_type: pageTypeOverride?.content || pageType
        };
        if (seriesId) metadata.series_id = seriesId;
        return metadata;
    }

    let preferences = readPreferences();

    if (hasContainer) {
        window.dataLayer = window.dataLayer || [];
        window.gtag = function () { window.dataLayer.push(arguments); };

        // This script runs in the head, before GTM is requested.
        window.gtag('consent', 'default', googleConsent({ analytics: false, marketing: false }));
        window.gtag('set', 'ads_data_redaction', true);
        if (preferences) window.gtag('consent', 'update', googleConsent(preferences));

        // Make page attributes available to the Google tag before its first page_view.
        window.dataLayer.push(pageAnalytics());
        window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
        const gtm = document.createElement('script');
        gtm.async = true;
        gtm.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(containerId);
        document.head.append(gtm);
    }

    const styles = document.createElement('link');
    styles.rel = 'stylesheet';
    styles.href = new URL('../css/cookie-consent.css', script.src).href;
    document.head.append(styles);

    function mountPreferences() {
        const panel = document.createElement('section');
        panel.className = 'site-consent';
        panel.id = 'site-cookie-preferences';
        panel.setAttribute('aria-labelledby', 'site-consent-title');
        panel.innerHTML = `
            <button type="button" class="site-consent-close" data-choice="close" aria-label="Close cookie preferences">×</button>
            <h2 id="site-consent-title">Cookie preferences</h2>
            <p>Choose whether to allow optional analytics and advertising cookies.
                Essential cookies are always on. <a>Privacy policy</a></p>
            <button type="button" class="site-consent-customize" data-choice="custom" aria-controls="site-consent-options" aria-expanded="false">Customize</button>
            <fieldset id="site-consent-options" hidden>
                <legend>Optional cookies</legend>
                <label><input type="checkbox" name="analytics"> Analytics</label>
                <label><input type="checkbox" name="marketing"> Advertising</label>
            </fieldset>
            <div class="site-consent-actions">
                <button type="button" data-choice="reject">Reject all</button>
                <button type="button" data-choice="accept">Accept all</button>
                <button type="button" data-choice="save" hidden>Save preferences</button>
            </div>`;
        panel.querySelector('a').href = new URL('../privacy-policy.html#cookies', script.src).href;

        const reopen = document.createElement('button');
        reopen.type = 'button';
        reopen.className = 'site-consent-reopen';
        reopen.textContent = 'Cookies';
        reopen.setAttribute('aria-controls', panel.id);

        const options = panel.querySelector('fieldset');
        const analytics = options.querySelector('[name="analytics"]');
        const marketing = options.querySelector('[name="marketing"]');
        const customize = panel.querySelector('[data-choice="custom"]');
        const save = panel.querySelector('[data-choice="save"]');
        const close = panel.querySelector('[data-choice="close"]');
        let openedFromFooter = false;

        function setExpanded(expanded) {
            options.hidden = !expanded;
            save.hidden = !expanded;
            customize.setAttribute('aria-expanded', String(expanded));
            customize.textContent = expanded ? 'Hide options' : 'Customize';
        }

        function closePanel() {
            panel.hidden = true;
            reopen.setAttribute('aria-expanded', 'false');
            if (openedFromFooter) reopen.focus();
            openedFromFooter = false;
        }

        function saveChoice(allowAnalytics, allowMarketing, event) {
            preferences = {
                essential: true,
                analytics: allowAnalytics,
                marketing: allowMarketing,
                timestamp: new Date().toISOString()
            };
            const value = encodeURIComponent(JSON.stringify(preferences));
            const secure = location.protocol === 'https:' ? '; Secure' : '';
            try {
                document.cookie = cookieName + '=' + value + '; Max-Age=31536000; Path=/; SameSite=Lax' + secure;
            } catch {
                // Apply the choice for this page even if the browser blocks storage.
            }
            if (hasContainer) {
                window.gtag('consent', 'update', googleConsent(preferences));
                window.dataLayer.push(event);
            }
            closePanel();
        }

        reopen.addEventListener('click', function () {
            openedFromFooter = true;
            analytics.checked = preferences?.analytics ?? false;
            marketing.checked = preferences?.marketing ?? false;
            setExpanded(true);
            panel.hidden = false;
            reopen.setAttribute('aria-expanded', 'true');
            analytics.focus();
        });

        customize.addEventListener('click', () => setExpanded(options.hidden));
        close.addEventListener('click', closePanel);
        panel.addEventListener('keydown', function (event) {
            if (event.key === 'Escape') closePanel();
        });
        panel.querySelector('[data-choice="reject"]').addEventListener('click', function () {
            saveChoice(false, false, { event: 'consent_denied', consent_type: 'non-essential' });
        });
        panel.querySelector('[data-choice="accept"]').addEventListener('click', function () {
            saveChoice(true, true, { event: 'consent_granted', consent_type: 'all' });
        });
        save.addEventListener('click', function () {
            saveChoice(analytics.checked, marketing.checked, {
                event: 'consent_custom',
                analytics_consent: analytics.checked,
                marketing_consent: marketing.checked
            });
        });

        // Older pages still contain a hidden static banner. Use one UI regardless of template.
        document.getElementById('cookieBanner')?.remove();
        panel.hidden = Boolean(preferences);
        reopen.setAttribute('aria-expanded', String(!panel.hidden));
        document.body.prepend(panel);

        const footerLinks = document.querySelector('.footer-v2-wrapper .fc-center');
        if (footerLinks) {
            const privacy = footerLinks.querySelector('a[href$="privacy-policy.html"]');
            if (privacy) privacy.after(reopen);
            else footerLinks.append(reopen);
        } else {
            const footer = document.querySelector('footer') || document.body;
            const control = document.createElement('div');
            control.className = 'site-consent-footer';
            control.append(reopen);
            footer.append(control);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mountPreferences, { once: true });
    } else {
        mountPreferences();
    }
})();
