(() => {
  const header = document.querySelector('.site > .header');
  if (!header) return;

  const updateHeight = () => {
    document.documentElement.style.setProperty('--header-height', `${header.offsetHeight}px`);
  };

  updateHeight();
  if (window.ResizeObserver) new ResizeObserver(updateHeight).observe(header);
})();
