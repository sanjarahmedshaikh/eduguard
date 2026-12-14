const host = window.location.hostname;
const isLocal = host === 'localhost' || host === '127.0.0.1' || /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(host);

window.API_BASE = isLocal
    ? `http://${host}:5500/api`
    : 'https://eduguard-2xfk.onrender.com/api';
var API_BASE = window.API_BASE;

window.escapeHtml = function (value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[char]));
};

// Universal Responsive Navigation (280px Foldables -> iPad Mini/Pro -> 4K Desktops)
(() => {
    const page = window.location.pathname.split('/').pop() || 'index.html';
    const studentPages = ['student-dashboard.html', 'student-results.html', 'profile.html'];
    const teacherPages = ['teacher-dashboard.html', 'create-exam.html', 'teacher-results.html', 'review-exam.html'];
    if (!studentPages.includes(page) && !teacherPages.includes(page)) return;

    // 1024px ensures all phones, foldables, and portrait tablets (including 744px & 768px iPad Mini)
    // get the floating thumb-friendly pill bar, while laptops/desktops/landscape tablets get the full sidebar.
    const DESKTOP_BREAKPOINT = 1024;

    const user = (() => {
        try { return JSON.parse(sessionStorage.getItem('eduguard_user')); } catch { return null; }
    })();
    const isTeacher = teacherPages.includes(page) || (page === 'profile.html' && user?.role === 'teacher');
    const routes = isTeacher
        ? ['teacher-dashboard.html', 'create-exam.html', 'profile.html']
        : studentPages;

    const tabIndexMap = {
        'student-dashboard.html': 0,
        'student-results.html': 1,
        'teacher-dashboard.html': 0,
        'teacher-results.html': 0,
        'create-exam.html': 1,
        'review-exam.html': 1,
        'profile.html': 2
    };
    const initialTab = tabIndexMap[page];
    if (initialTab === undefined) return;

    // Inject fluid, universal CSS before first paint
    const style = document.createElement('style');
    style.textContent = `
        /* Prevent horizontal overflow on tiny screens (e.g., 280px Galaxy Fold) */
        html, body {
            max-width: 100%;
            overflow-x: hidden;
        }

        @media (max-width: ${DESKTOP_BREAKPOINT - 1}px) {
            #sidebar {
                position: fixed !important;
                left: 50% !important;
                right: auto !important;
                transform: translateX(-50%) !important;
                bottom: max(14px, calc(10px + env(safe-area-inset-bottom))) !important;
                /* Fluid width: adapts from 260px on narrow phones up to 440px on iPads */
                width: min(calc(100vw - 24px), 440px) !important;
                height: clamp(58px, 8vh, 66px) !important;
                margin: 0 !important;
                display: grid !important;
                grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
                align-items: center !important;
                border-radius: 9999px !important;
                background-color: rgba(255, 255, 255, 0.94) !important;
                backdrop-filter: blur(16px) !important;
                -webkit-backdrop-filter: blur(16px) !important;
                border: 1px solid rgba(229, 229, 234, 0.9) !important;
                padding: 6px !important;
                box-shadow: 0 10px 30px rgba(0, 0, 0, 0.12) !important;
                touch-action: pan-y;
                transition: none !important;
                z-index: 9999 !important;
                overflow: hidden !important;
            }

            /* CRITICAL FIX: Hide logo/header/text/logout inside #sidebar on mobile & tablet
               so they never hijack the 3 grid columns on >=768px screens like iPad Mini */
            #sidebar > :not(.active-bubble):not(.nav-container):not(.bottom-container):not(.tab-btn),
            #sidebar .bottom-container > :not(button[title="Profile"]),
            #sidebar .tab-btn .nav-badge,
            #sidebar .sidebar-text {
                display: none !important;
            }

            /* Unwrap containers so the 3 tab buttons sit directly in the 3-column grid */
            #sidebar .nav-container,
            #sidebar .bottom-container {
                display: contents !important;
            }

            #sidebar .active-bubble {
                display: block !important;
                position: absolute !important;
                top: 6px !important;
                bottom: 6px !important;
                left: 6px !important;
                width: calc((100% - 12px) / 3) !important;
                border-radius: 9999px !important;
                background-color: ${isTeacher ? 'rgba(79, 70, 229, 0.14)' : 'rgba(234, 88, 12, 0.14)'} !important;
                transform: translateX(${initialTab * 100}%);
                transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), scale 0.15s ease;
                pointer-events: none !important;
                z-index: 0 !important;
            }

            #sidebar .active-bubble.dragging {
                transition: scale 0.15s ease !important;
                scale: 1.04;
            }

            #sidebar .tab-btn,
            #sidebar .nav-container button,
            #sidebar .bottom-container button[title="Profile"] {
                position: relative !important;
                z-index: 1 !important;
                display: flex !important;
                flex-direction: column !important;
                align-items: center !important;
                justify-content: center !important;
                gap: 2px !important;
                width: 100% !important;
                height: 100% !important;
                padding: 4px 2px !important;
                margin: 0 !important;
                border-radius: 9999px !important;
                background: transparent !important;
                border: none !important;
                box-shadow: none !important;
                font-size: clamp(9.5px, 2.5vw, 11px) !important;
                line-height: 1.1 !important;
                font-weight: 700 !important;
                color: #6b7280 !important;
                white-space: nowrap !important;
                overflow: hidden !important;
                text-overflow: ellipsis !important;
                transition: color 0.2s ease !important;
                -webkit-tap-highlight-color: transparent;
            }

            #sidebar .tab-btn svg {
                width: clamp(18px, 4.5vw, 21px) !important;
                height: clamp(18px, 4.5vw, 21px) !important;
                flex-shrink: 0 !important;
            }

            #sidebar .tab-btn.active {
                color: ${isTeacher ? '#4338ca' : '#c2410c'} !important;
                font-weight: 800 !important;
            }

            /* Ensure main content never gets stuck behind the pill bar or shifted by md:ml-* */
            main {
                margin-left: 0 !important;
                width: 100% !important;
                padding-bottom: calc(96px + env(safe-area-inset-bottom)) !important;
            }
        }

        /* Ultra-wide / 4K monitor protection: keep content centered and readable */
        @media (min-width: 1600px) {
            main > div,
            main > section {
                max-width: 1440px;
                margin-left: auto;
                margin-right: auto;
            }
        }
    `;
    document.head.appendChild(style);

    document.addEventListener('DOMContentLoaded', () => {
        let pillBar = document.getElementById('sidebar');
        if (!pillBar && page === 'profile.html') {
            const items = isTeacher
                ? [
                    { href: 'teacher-dashboard.html', icon: 'layout-dashboard', label: 'Dashboard' },
                    { href: 'create-exam.html', icon: 'plus-circle', label: 'Create Exam' },
                    { href: 'profile.html', icon: 'user', label: 'Profile' }
                ]
                : [
                    { href: 'student-dashboard.html', icon: 'book-open', label: 'Assessments' },
                    { href: 'student-results.html', icon: 'history', label: 'My History' },
                    { href: 'profile.html', icon: 'user', label: 'Profile' }
                ];

            pillBar = document.createElement('nav');
            pillBar.id = 'sidebar';
            pillBar.className = 'lg:hidden ios-pill-bar';
            pillBar.innerHTML = items.map(item => `
                <button type="button" data-href="${item.href}"
                    class="tab-btn flex flex-col items-center justify-center gap-0.5 text-gray-500 font-bold"
                    title="${item.label}">
                    <i data-lucide="${item.icon}" class="w-[20px] h-[20px] flex-shrink-0"></i>
                    <span>${item.label}</span>
                </button>
            `).join('');
            document.body.insertBefore(pillBar, document.querySelector('main'));
            if (window.lucide) lucide.createIcons();
        }
        if (!pillBar) return;

        pillBar.classList.add('ios-pill-bar');

        let bubble = document.getElementById('active-bubble');
        if (!bubble) {
            bubble = document.createElement('div');
            bubble.id = 'active-bubble';
            bubble.className = 'active-bubble lg:hidden';
            pillBar.prepend(bubble);
        }

        const tabs = pillBar.tagName === 'NAV'
            ? Array.from(pillBar.querySelectorAll('.tab-btn'))
            : [
                ...Array.from(pillBar.querySelectorAll('.nav-container button')),
                pillBar.querySelector('.bottom-container button[title="Profile"]')
            ].filter(Boolean);

        // Ensure every button has a text label on mobile/tablet even if desktop HTML hides text in a span
        const fallbackLabels = isTeacher
            ? ['Dashboard', 'Create Exam', 'Profile']
            : ['Assessments', 'My History', 'Profile'];

        tabs.forEach((tab, idx) => {
            tab.classList.add('tab-btn');
            if (!tab.dataset.href && routes[idx]) tab.dataset.href = routes[idx];
            if (!tab.querySelector('span') && fallbackLabels[idx]) {
                const labelSpan = document.createElement('span');
                labelSpan.textContent = fallbackLabels[idx];
                tab.appendChild(labelSpan);
            }
        });

        let suppressClick = false;
        tabs.forEach((tab, idx) => {
            tab.addEventListener('click', (e) => {
                if (window.innerWidth >= DESKTOP_BREAKPOINT) return;
                if (suppressClick) {
                    e.preventDefault();
                    e.stopPropagation();
                    return;
                }
                if (idx !== initialTab && tab.dataset.href) {
                    e.preventDefault();
                    e.stopPropagation();
                    moveBubble(idx, true);
                    const targetUrl = tab.dataset.href;
                    setTimeout(() => {
                        if (window.sidebarNavigate) window.sidebarNavigate(targetUrl);
                        else if (window.safeNavigate) window.safeNavigate(targetUrl);
                        else window.location.href = targetUrl;
                    }, 240);
                }
            }, true);
        });

        let currentIndex = initialTab;
        let isPointerDown = false;
        let isDragging = false;
        let startX = 0;

        const getTabWidth = () => (pillBar.clientWidth - 12) / tabs.length;

        function moveBubble(index, animate = true) {
            if (window.innerWidth >= DESKTOP_BREAKPOINT) return;
            currentIndex = Math.max(0, Math.min(tabs.length - 1, index));
            if (!animate) bubble.style.transition = 'none';
            bubble.classList.remove('dragging');
            bubble.style.transform = `translateX(${currentIndex * 100}%)`;
            if (!animate) {
                void bubble.offsetWidth;
                bubble.style.transition = '';
            }
            tabs.forEach((tab, idx) => tab.classList.toggle('active', idx === currentIndex));
        }

        pillBar.addEventListener('pointerdown', (e) => {
            if (window.innerWidth >= DESKTOP_BREAKPOINT) return;
            isPointerDown = true;
            isDragging = false;
            startX = e.clientX;
        });

        pillBar.addEventListener('pointermove', (e) => {
            if (!isPointerDown || window.innerWidth >= DESKTOP_BREAKPOINT) return;
            if (!isDragging && Math.abs(e.clientX - startX) > 6) {
                isDragging = true;
                bubble.classList.add('dragging');
                pillBar.setPointerCapture(e.pointerId);
            }
            if (!isDragging) return;

            const tabWidth = getTabWidth();
            const maxTranslate = tabWidth * (tabs.length - 1);
            const rect = pillBar.getBoundingClientRect();
            const targetX = Math.max(0, Math.min(maxTranslate, e.clientX - rect.left - 6 - tabWidth / 2));
            bubble.style.transform = `translateX(${targetX}px)`;

            const hoverIndex = Math.round(targetX / tabWidth);
            tabs.forEach((tab, idx) => tab.classList.toggle('active', idx === hoverIndex));
        });

        function onPointerEnd(e) {
            if (!isPointerDown) return;
            isPointerDown = false;
            if (!isDragging) return;
            isDragging = false;
            suppressClick = true;
            setTimeout(() => { suppressClick = false; }, 50);

            const tabWidth = getTabWidth();
            const rect = pillBar.getBoundingClientRect();
            const dropX = e.clientX - rect.left - 6 - tabWidth / 2;
            const snappedIndex = Math.max(0, Math.min(tabs.length - 1, Math.round(dropX / tabWidth)));

            moveBubble(snappedIndex, true);
            if (snappedIndex !== initialTab && tabs[snappedIndex]?.dataset.href) {
                const targetUrl = tabs[snappedIndex].dataset.href;
                setTimeout(() => {
                    if (window.sidebarNavigate) window.sidebarNavigate(targetUrl);
                    else if (window.safeNavigate) window.safeNavigate(targetUrl);
                    else window.location.href = targetUrl;
                }, 220);
            }
        }

        pillBar.addEventListener('pointerup', onPointerEnd);
        pillBar.addEventListener('pointercancel', onPointerEnd);
        window.addEventListener('resize', () => moveBubble(currentIndex, false));
        moveBubble(initialTab, false);
    });
})();