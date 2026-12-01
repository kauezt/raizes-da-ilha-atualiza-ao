/* ============ Raízes da Ilha — comportamento ============ */
(() => {
  'use strict';

  // Rascunho salvo pelo painel (admin.html) neste navegador tem prioridade.
  const DRAFT_KEY = 'raizes-site-rascunho';
  let S = window.SITE;
  try {
    const draft = localStorage.getItem(DRAFT_KEY);
    if (draft) { S = JSON.parse(draft); showDraftBar(); }
  } catch (_) { /* ignora rascunho inválido */ }

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const br = (v) => esc(v).replace(/\n/g, '<br>');
  const brl = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const wa = (msg, num = S.whatsapp) => `https://wa.me/${String(num).replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;
  const fmtPhone = (d) => { d = String(d).replace(/\D/g, ''); return d.length === 13 ? `+55 (${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}` : `+${d}`; };
  const icon = (id, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const PH = '<span class="ph" aria-hidden="true"><svg><use href="#i-palm"/></svg></span>';
  const img = (src, alt = '', lazy = true) => src
    ? `<img src="${esc(src)}" alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ''} onerror="this.outerHTML='${PH.replace(/"/g, '&quot;')}'">`
    : PH;
  const list = (v) => Array.isArray(v) ? v : String(v || '').split('\n').filter(Boolean);
  const T = S.textos || {};

  /* ---------- textos e imagens fixos ---------- */
  $$('[data-t]').forEach((el) => { const v = T[el.dataset.t]; if (v != null) el.innerHTML = br(v); });
  $$('[data-t-site]').forEach((el) => { const v = S[el.dataset.tSite]; if (v != null) el.textContent = v; });
  $$('[data-img]').forEach((el) => { const v = (S.imagens || {})[el.dataset.img]; if (v) el.src = v; });
  document.title = `${S.nome} — Turismo, Cultura e Natureza na Raposa`;

  /* ---------- experiências ---------- */
  $('#expCards').innerHTML = S.experiencias.map((c, i) => `
    <button class="exp-card exp-card--${esc(c.cor)}" data-cat="${i}">
      ${icon(c.icone)}<strong>${esc(c.titulo)}</strong><small>${esc(c.sub)}</small>
    </button>`).join('');

  const expModal = $('#expModal');
  $('#expCards').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    const c = S.experiencias[b.dataset.cat];
    $('#expModalSub').textContent = c.sub;
    $('#expModalTitle').textContent = c.titulo;
    $('#expModalItems').innerHTML = c.itens.length ? c.itens.map((it) => `
      <article class="exp-item"><div class="card__img">${img(it.foto, it.nome)}</div>
      <div><h3>${esc(it.nome)}</h3><p>${esc(it.texto)}</p></div></article>`).join('')
      : '<p class="muted">Em breve novidades nesta categoria.</p>';
    expModal.showModal();
  });

  /* ---------- pacotes ---------- */
  $('#pacotesGrid').innerHTML = S.pacotes.map((p) => `
    <article class="card reveal">
      <div class="card__img">${img(p.foto, p.nome)}${p.destaque ? '<span class="ribbon">Mais procurado</span>' : ''}</div>
      <div class="card__body">
        <h3>${esc(p.nome)}</h3>
        <div class="card__meta"><span>⏱ ${esc(p.duracao)}</span><span>👥 ${esc(p.pessoas)}</span></div>
        <p class="muted">${esc(p.descricao)}</p>
        <ul class="checks">${list(p.inclusos).map((x) => `<li>${icon('check')}${esc(x)}</li>`).join('')}</ul>
        <div class="price">
          <div>${p.promo ? `<s>${brl(p.preco)}</s><strong>${brl(p.promo)}</strong>` : `<strong>${brl(p.preco)}</strong>`}<small>por pacote</small></div>
          <a class="btn btn--green" target="_blank" rel="noopener" href="${wa(`Olá! Tenho interesse no pacote "${p.nome}". Pode me passar disponibilidade?`)}">Reservar</a>
        </div>
      </div>
    </article>`).join('');

  /* ---------- passeio ---------- */
  const P = S.passeio;
  $('#passeioFoto').src = P.foto;
  $('#passeioNome').textContent = P.nome;
  $('#passeioTexto').textContent = P.texto;
  $('#passeioSpecs').innerHTML = P.detalhes.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
  $('#passeioPreco').textContent = brl(P.preco);
  $('#passeioCta').href = wa(`Olá! Quero fazer o passeio "${P.nome}". Quais horários a maré permite?`);
  $('#avisoMare').textContent = S.avisoMare;
  $('#avisoMare2').textContent = S.avisoMare;

  /* ---------- hospedagem ---------- */
  $('#hospGrid').innerHTML = S.hospedagem.map((h) => `
    <article class="card reveal">
      <div class="card__img">${img(h.foto, h.nome)}</div>
      <div class="card__body">
        <h3>${esc(h.nome)}</h3>
        <div class="card__meta"><span>👥 ${esc(h.capacidade)}</span></div>
        <p class="muted">${esc(h.descricao)}</p>
        <ul class="checks">${list(h.comodidades).map((x) => `<li>${icon('check')}${esc(x)}</li>`).join('')}</ul>
        <div class="price">
          <div><strong>${brl(h.preco)}</strong><small>por diária</small></div>
          <a class="btn btn--green" target="_blank" rel="noopener" href="${wa(`Olá! Gostaria de consultar disponibilidade da hospedagem "${h.nome}".`)}">Consultar datas</a>
        </div>
      </div>
    </article>`).join('');

  /* ---------- restaurante ---------- */
  const R = S.restaurante;
  $('#restFoto').src = R.foto;
  $('#restNome').textContent = R.nome;
  $('#restDesc').textContent = R.descricao;
  $('#restEnd').textContent = R.endereco;
  $('#restHora').textContent = R.horarioTexto;
  $('#restTel').innerHTML = `<a href="tel:+${String(R.whatsapp).replace(/\D/g, '')}">${esc(R.telefone)}</a>`;
  $('#restCta').href = wa(`Olá! Gostaria de ver o cardápio / fazer um pedido no ${R.nome}.`, R.whatsapp);
  $('#restMenu').innerHTML = R.cardapio.map(([n, d]) => `<li><strong>${esc(n)}</strong><span>${esc(d)}</span></li>`).join('');
  const updateStatus = () => {
    const h = new Date().getHours() + new Date().getMinutes() / 60;
    const open = h >= Number(R.abre) && h < Number(R.fecha);
    const st = $('#restStatus');
    st.textContent = open ? 'Aberto agora' : 'Fechado agora';
    st.classList.toggle('is-open', open);
  };
  updateStatus(); setInterval(updateStatus, 60000);

  /* ---------- galeria + lightbox ---------- */
  $('#galGrid').innerHTML = S.galeria.map((g, i) => `
    <button class="gal__item reveal" data-i="${i}" aria-label="Ampliar: ${esc(g.titulo)}">${img(g.foto, g.titulo)}<span>${esc(g.titulo)}</span></button>`).join('');
  const lb = $('#lightbox'); let cur = 0;
  const show = (i) => { cur = (i + S.galeria.length) % S.galeria.length; const g = S.galeria[cur]; $('#lbImg').src = g.foto; $('#lbImg').alt = g.titulo; $('#lbCap').textContent = g.titulo; };
  $('#galGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { show(+b.dataset.i); lb.showModal(); } });
  $('#lbPrev').onclick = () => show(cur - 1);
  $('#lbNext').onclick = () => show(cur + 1);
  lb.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') show(cur - 1); if (e.key === 'ArrowRight') show(cur + 1); });

  /* ---------- depoimentos ---------- */
  $('#depGrid').innerHTML = S.depoimentos.map((d) => `
    <blockquote class="dep-card reveal" style="margin:0">
      <div class="stars" aria-label="5 estrelas">★★★★★</div>
      <p>${esc(d.texto)}</p>
      <footer><span class="avatar">${esc(d.nome.trim()[0] || '?')}</span><div><strong>${esc(d.nome)}</strong><small>${esc(d.data)}</small></div></footer>
    </blockquote>`).join('');

  /* ---------- contato / rodapé ---------- */
  $('#ctWhats').href = wa(S.whatsappMsg); $('#ctWhats').textContent = fmtPhone(S.whatsapp);
  $('#ctMail').href = `mailto:${S.email}`; $('#ctMail').textContent = S.email;
  $('#ctLocal').textContent = S.local;
  $('#ctCta').href = wa(S.whatsappMsg);
  $('#fab').href = wa(S.whatsappMsg);
  $('#sIg').href = S.redes.instagram; $('#sYt').href = S.redes.youtube; $('#sTt').href = S.redes.tiktok;
  $('#ano').textContent = new Date().getFullYear();

  /* ---------- modais ---------- */
  const planner = $('#planner');
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-open-planner]')) {
      e.preventDefault();
      $$('dialog[open]').forEach((d) => d.close());
      closeMenu();
      planner.showModal();
    }
    if (e.target.closest('[data-close]')) e.target.closest('dialog').close();
  });
  $$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

  $('#plannerForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const exps = f.getAll('exp');
    const nome = String(f.get('nome') || '').trim();
    const err = $('#formErr');
    if (!exps.length) { err.textContent = 'Escolha pelo menos uma experiência.'; return; }
    if (!nome) { err.textContent = 'Informe seu nome.'; e.target.nome.focus(); return; }
    err.textContent = '';
    const data = f.get('data') ? new Date(f.get('data') + 'T12:00').toLocaleDateString('pt-BR') : 'a definir';
    const msg = [
      `Olá! Sou ${nome} e gostaria de um orçamento com o ${S.nome}.`, '',
      `• Experiências: ${exps.join(', ')}`,
      `• Pessoas: ${f.get('adultos')} adulto(s)${+f.get('criancas') ? ` e ${f.get('criancas')} criança(s)` : ''}`,
      `• Data: ${data}`,
      f.get('obs') ? `• Observações: ${f.get('obs')}` : '', '',
      'Poderiam me passar valores e disponibilidade?',
    ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
    const link = wa(msg);
    const l = $('#waLink'); l.href = link; l.classList.add('show');
    try { window.open(link, '_blank', 'noopener'); } catch (_) { /* o link acima resolve */ }
  });

  /* ---------- navegação ---------- */
  const nav = $('#nav'), burger = $('#burger');
  const onScroll = () => nav.classList.toggle('is-solid', scrollY > 40);
  onScroll(); addEventListener('scroll', onScroll, { passive: true });
  function closeMenu() { nav.classList.remove('is-open'); burger.setAttribute('aria-expanded', 'false'); }
  burger.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open');
    burger.setAttribute('aria-expanded', String(open));
  });
  $$('#menu a').forEach((a) => a.addEventListener('click', closeMenu));

  const links = $$('#menu a');
  const spy = new IntersectionObserver((ents) => ents.forEach((en) => {
    if (en.isIntersecting) links.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${en.target.id}`));
  }), { rootMargin: '-45% 0px -50% 0px' });
  $$('main section[id]').forEach((s) => spy.observe(s));

  /* ---------- animação ao rolar ---------- */
  const io = new IntersectionObserver((ents) => ents.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
  }), { threshold: 0.12 });
  $$('.reveal').forEach((el) => io.observe(el));

  /* ---------- aviso de rascunho ---------- */
  function showDraftBar() {
    const bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:60;background:#fff7e6;border:1px solid #f2d79c;color:#6a4a0c;padding:10px 14px;border-radius:12px;font:500 13px Inter,sans-serif;box-shadow:0 8px 20px -8px rgba(0,0,0,.3);max-width:calc(100% - 100px)';
    bar.innerHTML = '✏️ Você está vendo um <b>rascunho</b> salvo neste navegador. <a href="admin.html">Abrir painel</a>';
    document.body.appendChild(bar);
  }
})();
