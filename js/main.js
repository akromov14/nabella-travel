(() => {
  // AOS
  AOS.init({ once: true, offset: 80, duration: 800 });

  // Loader
  window.addEventListener("load", () => {
    setTimeout(() => {
      const loader = $("#loader");
      if (loader) {
        loader.style.opacity = "0";
        setTimeout(() => loader.remove(), 450);
      }
    }, 650);
  });

  // Mobile menu
  $("#mobileBtn")?.addEventListener("click", () =>
    $("#mobileMenu")?.classList.toggle("hidden")
  );
  $("#openLeadMobile")?.addEventListener("click", () => openModal());

  // Lang menu
  $("#langBtn")?.addEventListener("click", () =>
    $("#langMenu")?.classList.toggle("hidden")
  );
  $$("#langMenu .menu-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const lang = btn.dataset.lang;
      setLang(lang);
      $("#langMenu")?.classList.add("hidden");
    });
  });

  // Modal
  const modal = $("#leadModal");
  const openModal = () => modal?.classList.remove("hidden");
  const closeModal = () => modal?.classList.add("hidden");

  $("#openLead")?.addEventListener("click", openModal);
  $("#closeLead")?.addEventListener("click", closeModal);
  $("#ctaPrimary")?.addEventListener("click", openModal);

  modal?.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });

  // i18n
  const applyI18n = () => {
    const lang = window.NABELLA_I18N.current;
    const dict = window.NABELLA_I18N.strings[lang];

    // text nodes
    $$("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (dict[key]) el.textContent = dict[key];
    });

    // placeholders
    $$("[data-ph]").forEach((el) => {
      const key = el.getAttribute("data-ph");
      if (dict[key]) el.setAttribute("placeholder", dict[key]);
    });

    // update lang label
    $("#langLabel").textContent = lang.toUpperCase();
  };

  const setLang = (lang) => {
    window.NABELLA_I18N.current = lang;
    applyI18n();
    renderTours(currentFilter);
    renderReviews();
  };

  // Tours render
  let currentFilter = "all";
  const renderTours = (filter = "all") => {
    currentFilter = filter;
    const lang = window.NABELLA_I18N.current;
    const grid = $("#toursGrid");
    if (!grid) return;

    const tours = window.NABELLA_DATA.tours.filter((t) =>
      filter === "all" ? true : t.cat === filter
    );

    grid.innerHTML = tours
      .map((t) => {
        const title = t.title[lang] || t.title.uz;
        const desc = t.desc[lang] || t.desc.uz;

        return `
          <article class="tour-card" data-aos="fade-up">
            <div class="relative">
              <img class="tour-img" src="${t.img}" alt="${title}">
              <div class="absolute top-3 left-3 pill">
                <i class="fa-solid fa-crown"></i>
                <span>From $${t.priceFrom}</span>
              </div>
            </div>
  
            <div class="p-5">
              <h3 class="font-serif text-xl font-bold text-ink">${title}</h3>
              <p class="mt-2 text-ink/60 text-sm leading-relaxed">${desc}</p>
  
              <div class="mt-4 tour-meta">
                <span class="pill"><i class="fa-regular fa-clock"></i>${
                  t.duration
                }</span>
                <span class="pill"><i class="fa-solid fa-tag"></i>${t.cat.toUpperCase()}</span>
              </div>
  
              <div class="mt-5 flex gap-2">
                <button class="btn-primary flex-1 justify-center js-lead" data-tour="${
                  t.id
                }">
                  <span>Lead</span><i class="fa-solid fa-arrow-right"></i>
                </button>
                <button class="btn-ghost text-ink border border-black/10 bg-black/[.02] hover:bg-black/[.04] px-4">
                  <i class="fa-regular fa-heart"></i>
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    // attach lead buttons
    $$(".js-lead").forEach((btn) => {
      btn.addEventListener("click", () => {
        openModal();
        // prefill
        const id = btn.dataset.tour;
        const tour = window.NABELLA_DATA.tours.find((x) => x.id === id);
        const form = $("#leadForm");
        if (tour && form) {
          form.destination.value = tour.title[lang] || tour.title.uz;
          form.comment.value = `Interested in: ${
            tour.title[lang] || tour.title.uz
          }.`;
        }
      });
    });
  };

  // Filter chips
  $$(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      $$(".chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      renderTours(chip.dataset.filter);
    });
  });

  // Reviews
  const renderReviews = () => {
    const lang = window.NABELLA_I18N.current;
    const grid = $("#reviewsGrid");
    if (!grid) return;

    grid.innerHTML = window.NABELLA_DATA.reviews
      .map((r) => {
        const txt = r.text[lang] || r.text.uz;
        const stars = Array.from({ length: 5 })
          .map(
            (_, i) =>
              `<i class="fa-star ${
                i < r.rate
                  ? "fa-solid text-[color:var(--royal)]"
                  : "fa-regular text-black/25"
              }"></i>`
          )
          .join("");
        return `
          <div class="feature-card">
            <div class="flex items-center justify-between">
              <div class="font-bold">${r.name}</div>
              <div class="flex gap-1">${stars}</div>
            </div>
            <p class="mt-3 text-ink/70">${txt}</p>
          </div>
        `;
      })
      .join("");
  };

  // Submit to Worker
  const API_BASE = ""; // same domain. If separate: "https://your-worker.yourdomain.com"

  async function sendLead(payload) {
    const res = await fetch(`${API_BASE}/api/lead`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(txt || `HTTP ${res.status}`);
    }
    return res.json();
  }

  const bindForm = (formId, btnId) => {
    const form = $(formId);
    const btn = $(btnId);
    if (!form) return;

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      data.adults = Number(data.adults || 1);
      data.children = Number(data.children || 0);
      data.lang = window.NABELLA_I18N.current;
      data.page = location.pathname;

      try {
        ui.setLoading(btn, true, "Sending...");
        await sendLead(data);
        ui.toast("✅ Sent! Manager will contact you.");
        form.reset();
        if (formId === "#leadForm") $("#leadModal")?.classList.add("hidden");
      } catch (err) {
        console.error(err);
        ui.toast("❌ Error. Try again.");
      } finally {
        ui.setLoading(btn, false);
      }
    });
  };

  bindForm("#leadForm", "#leadSubmit");
  bindForm("#quickForm", "#quickSubmit");
  bindForm("#contactForm", "#contactSubmit");

  // 3D Hero (simple premium particles / globe-ish)
  function initHero3D() {
    const canvas = $("#hero3d");
    if (!canvas || !window.THREE) return;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
    });
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 0, 6);

    const resize = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", resize);
    resize();

    // lights
    const light1 = new THREE.PointLight(0xffffff, 1.2);
    light1.position.set(5, 3, 6);
    scene.add(light1);
    scene.add(new THREE.AmbientLight(0xffffff, 0.4));

    // geometry: "royal globe" (stylized)
    const geo = new THREE.IcosahedronGeometry(1.6, 3);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x305cde,
      metalness: 0.4,
      roughness: 0.25,
      transparent: true,
      opacity: 0.9,
    });
    const globe = new THREE.Mesh(geo, mat);
    scene.add(globe);

    // wire overlay
    const wire = new THREE.LineSegments(
      new THREE.WireframeGeometry(geo),
      new THREE.LineBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.22,
      })
    );
    globe.add(wire);

    // small floating particles
    const pCount = 240;
    const pGeo = new THREE.BufferGeometry();
    const pos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pos[i * 3 + 0] = (Math.random() * 2 - 1) * 7;
      pos[i * 3 + 1] = (Math.random() * 2 - 1) * 4;
      pos[i * 3 + 2] = (Math.random() * 2 - 1) * 6;
    }
    pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.02,
      transparent: true,
      opacity: 0.55,
    });
    const points = new THREE.Points(pGeo, pMat);
    scene.add(points);

    let t = 0;
    const animate = () => {
      t += 0.005;
      globe.rotation.y += 0.003;
      globe.rotation.x = Math.sin(t) * 0.06;
      points.rotation.y -= 0.0009;

      // mouse parallax
      renderer.render(scene, camera);
      requestAnimationFrame(animate);
    };
    animate();

    // GSAP micro
    gsap.fromTo(
      globe.scale,
      { x: 0.8, y: 0.8, z: 0.8 },
      { x: 1, y: 1, z: 1, duration: 1.2, ease: "expo.out" }
    );
  }

  // Init
  setLang("uz");
  renderTours("all");
  renderReviews();
  initHero3D();
})();
