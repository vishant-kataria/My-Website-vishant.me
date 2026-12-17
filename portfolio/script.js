/* ====== 1. HARDWARE-ACCELERATED CUSTOM CURSOR ring====== */
(function () {
    var ring = document.getElementById('cr'), dot = document.getElementById('cd');
    var mx = -100, my = -100, rx = -100, ry = -100, LERP = 0.55;
    function lerp(a, b, t) { return a + (b - a) * t; }
    function tick() {
        dot.style.transform = 'translate3d(' + (mx - 3) + 'px,' + (my - 3) + 'px,0)';
        rx = lerp(rx, mx - 18, LERP); ry = lerp(ry, my - 18, LERP);
        ring.style.transform = 'translate3d(' + rx + 'px,' + ry + 'px,0)';
        requestAnimationFrame(tick);
    }
    document.addEventListener('mousemove', function (e) { mx = e.clientX; my = e.clientY; }, { passive: true });
    var sel = 'a,button,.btn,.tb,.pla,.col,.hb';
    document.addEventListener('mouseover', function (e) { if (e.target.closest(sel)) document.body.classList.add('ch'); });
    document.addEventListener('mouseout', function (e) { if (e.target.closest(sel)) document.body.classList.remove('ch'); });
    document.addEventListener('mouseleave', function () { ring.style.opacity = '0'; dot.style.opacity = '0'; });
    document.addEventListener('mouseenter', function () { ring.style.opacity = '1'; dot.style.opacity = '1'; });
    requestAnimationFrame(tick);
})();

/* ====== 2. PARTICLE NETWORK CANVAS ====== */
(function () {
    var cvs = document.getElementById('cvs'), ctx = cvs.getContext('2d');
    var W, H, nodes, COUNT = 90, MD = 140, CR = 160, mouse = { x: -999, y: -999 };
    function resize() { W = cvs.width = window.innerWidth; H = cvs.height = window.innerHeight; }
    function mk() { return { x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .45, vy: (Math.random() - .5) * .45, r: Math.random() * 2.2 + 1 }; }
    function init() { resize(); nodes = []; for (var i = 0; i < COUNT; i++)nodes.push(mk()); }
    function draw() {
        ctx.clearRect(0, 0, W, H);
        var i, j, n, a, b, dx, dy, d, f, spd, al;
        for (i = 0; i < nodes.length; i++) {
            n = nodes[i]; n.x += n.vx; n.y += n.vy;
            if (n.x < 0 || n.x > W) n.vx *= -1; if (n.y < 0 || n.y > H) n.vy *= -1;
            dx = n.x - mouse.x; dy = n.y - mouse.y; d = Math.sqrt(dx * dx + dy * dy);
            if (d < CR && d > 0) {
                f = (CR - d) / CR; n.vx += (dx / d) * f * .4; n.vy += (dy / d) * f * .4;
                spd = Math.sqrt(n.vx * n.vx + n.vy * n.vy); if (spd > 2.5) { n.vx = n.vx / spd * 2.5; n.vy = n.vy / spd * 2.5; }
            }
        }
        for (i = 0; i < nodes.length; i++) {
            for (j = i + 1; j < nodes.length; j++) {
                a = nodes[i]; b = nodes[j]; dx = a.x - b.x; dy = a.y - b.y; d = Math.sqrt(dx * dx + dy * dy);
                if (d < MD) {
                    al = (1 - d / MD) * .35; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
                    ctx.strokeStyle = 'rgba(168,85,247,' + al + ')'; ctx.lineWidth = .7; ctx.stroke();
                }
            }
        }
        for (i = 0; i < nodes.length; i++) {
            n = nodes[i];
            ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(56,189,248,0.7)'; ctx.shadowColor = 'rgba(56,189,248,0.6)'; ctx.shadowBlur = 6; ctx.fill(); ctx.shadowBlur = 0;
        }
        requestAnimationFrame(draw);
    }
    window.addEventListener('resize', init, { passive: true });
    window.addEventListener('mousemove', function (e) { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
    init(); draw();
})();

/* ====== 3. NAVBAR SCROLL ====== */
(function () {
    var nb = document.getElementById('nav');
    window.addEventListener('scroll', function () { nb.classList.toggle('sc', window.scrollY > 40); }, { passive: true });
})();

/* ====== 4. MOBILE MENU ====== */
(function () {
    var btn = document.getElementById('hbtn'), ov = document.getElementById('mob');
    var links = document.querySelectorAll('.ml'), open = false;
    function toggle() {
        open = !open; ov.classList.toggle('op', open);
        var b = btn.querySelectorAll('span');
        if (open) { b[0].style.transform = 'translateY(7px) rotate(45deg)'; b[1].style.opacity = '0'; b[2].style.transform = 'translateY(-7px) rotate(-45deg)'; }
        else { b[0].style.transform = ''; b[1].style.opacity = ''; b[2].style.transform = ''; }
    }
    btn.addEventListener('click', toggle);
    links.forEach(function (l) { l.addEventListener('click', function () { if (open) toggle(); }); });
})();

/* ====== 5. REVEAL ON SCROLL ====== */
(function () {
    var els = document.querySelectorAll('.rv');
    var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('vis'); obs.unobserve(e.target); } });
    }, { threshold: .12 });
    els.forEach(function (el) { obs.observe(el); });
})();

/* ====== 6. SKILL BARS ====== */
(function () {
    var fills = document.querySelectorAll('.sbf');
    var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) { e.target.style.width = e.target.dataset.w + '%'; obs.unobserve(e.target); } });
    }, { threshold: .3 });
    fills.forEach(function (f) { obs.observe(f); });
})();

/* ====== 7. ACTIVE NAV LINK ====== */
(function () {
    var secs = document.querySelectorAll('section[id]'), navAs = document.querySelectorAll('.nls a');
    window.addEventListener('scroll', function () {
        var cur = '';
        secs.forEach(function (s) { if (window.scrollY >= s.offsetTop - 150) cur = s.id; });
        if ((window.innerHeight + Math.round(window.scrollY)) >= document.body.offsetHeight - 2) {
            cur = secs[secs.length - 1].id;
        }
        navAs.forEach(function (a) { a.style.color = a.getAttribute('href') === '#' + cur ? 'var(--blue)' : ''; });
    }, { passive: true });
})();
