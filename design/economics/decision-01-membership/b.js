(() => {
  const sheet = document.getElementById('membership-sheet');
  const scrim = document.getElementById('scrim');
  const clubhouse = document.getElementById('clubhouse');
  const offer = document.getElementById('offer-view');
  const review = document.getElementById('review-view');
  const title = document.getElementById('sheet-title');
  const reopen = document.getElementById('reopen');
  const message = document.getElementById('closed-message');
  const scrollArea = document.querySelector('.sheet-scroll');
  const footer = document.querySelector('.sheet-footer');
  const updateScrollCue = () => {
    footer.classList.toggle('has-more', scrollArea.scrollHeight - scrollArea.clientHeight - scrollArea.scrollTop > 4);
  };
  scrollArea.addEventListener('scroll', updateScrollCue, { passive: true });
  new ResizeObserver(updateScrollCue).observe(scrollArea);
  document.fonts.ready.then(updateScrollCue);
  const close = () => {
    sheet.hidden = true;
    scrim.hidden = true;
    clubhouse.inert = false;
    message.hidden = false;
    reopen.focus({ preventScroll: true });
  };
  const showOffer = () => {
    offer.hidden = false;
    review.hidden = true;
    title.textContent = 'Club membership';
    updateScrollCue();
    document.getElementById('continue-club').focus({ preventScroll: true });
  };
  document.getElementById('close-sheet').addEventListener('click', close);
  document.getElementById('keep-free').addEventListener('click', close);
  document.getElementById('review-free').addEventListener('click', close);
  document.getElementById('continue-club').addEventListener('click', () => {
    offer.hidden = true;
    review.hidden = false;
    title.textContent = 'Review membership';
    document.getElementById('back-offer').focus({ preventScroll: true });
  });
  document.getElementById('back-offer').addEventListener('click', showOffer);
  reopen.addEventListener('click', () => {
    sheet.hidden = false;
    scrim.hidden = false;
    clubhouse.inert = true;
    message.hidden = true;
    showOffer();
  });
  document.addEventListener('keydown', event => {
    if (sheet.hidden) return;
    if (event.key === 'Escape') { close(); return; }
    if (event.key !== 'Tab') return;
    const controls = [...sheet.querySelectorAll('button')].filter(el => el.offsetParent !== null);
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
})();
