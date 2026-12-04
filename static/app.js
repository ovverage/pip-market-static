(() => {
  'use strict';

  const root = new URL('../', document.currentScript.src);
  const page = document.body.dataset.page;
  const products = window.PIP_PRODUCTS || [];
  const defaultDescription = document.querySelector('[data-product-content]')?.innerHTML;
  const defaultGallery = document.querySelector('.gallery-stage')?.cloneNode(true);
  const productTypes = {
    plugin: 'Плагин',
    theme: 'Тема',
    extension: 'Расширение',
    template: 'Шаблон',
    blocks: 'Блоки',
  };

  // Общие функции.
  const findProduct = (id) => products.find((product) => product.ID === id);
  const findLicense = (product, id) => product?.Licenses.find((license) => license.ID === id);
  const pageURL = (path = '') => new URL(path ? `${path}/index.html` : 'index.html', root);
  const formatPrice = (price) => `${Number(price).toLocaleString('ru-RU')} ₸`;
  const escapeHTML = (text) =>
    String(text).replace(
      /[&<>"']/g,
      (character) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[character],
    );

  function load(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(`pip-demo-${key}`)) ?? fallback;
    } catch {
      return fallback;
    }
  }

  function save(key, value) {
    try {
      localStorage.setItem(`pip-demo-${key}`, JSON.stringify(value));
      return true;
    } catch {
      showNotice('Браузер запретил сохранение. Разрешите локальное хранилище.');
      return false;
    }
  }

  function showNotice(text, container = document.querySelector('#content')) {
    let notice = container.querySelector('[data-demo-notice]');
    if (!notice) {
      notice = document.createElement('p');
      notice.className = 'notice';
      notice.dataset.demoNotice = '';
      notice.setAttribute('role', 'status');
      container.prepend(notice);
    }
    notice.textContent = text;
  }

  function setActive(link, active) {
    if (active) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }

  function toggleSelection(key, id) {
    let selected = load(key, []);
    if (selected.includes(id)) selected = selected.filter((item) => item !== id);
    else selected.push(id);
    if (!save(key, selected)) return null;
    return selected.includes(id);
  }

  function renderCards(container, items) {
    container.innerHTML = items.map((product) => product.Card).join('');
    container.querySelectorAll('.product-card').forEach((link, index) => {
      link.href = pageURL(`product/${items[index].ID}`);
    });
  }

  function updateCartCount() {
    const icon = document.querySelector('.cart-icon');
    if (!icon) return;
    icon.querySelector('span')?.remove();
    const count = Object.keys(load('cart', {})).length;
    if (count) {
      const badge = document.createElement('span');
      badge.textContent = count;
      icon.append(badge);
    }
    icon.setAttribute('aria-label', `Корзина, ${count} товаров`);
  }

  // Главная страница.
  function renderHome() {
    const platform = new URLSearchParams(location.search).get('platform') || '';
    const items = ['formflow', 'lumen', 'shield', 'turbina', 'atlas', 'gallery-pro']
      .map(findProduct)
      .filter((product) => !platform || product.Platform === platform)
      .slice(0, 4);
    renderCards(document.querySelector('.home-products'), items);
    for (const link of document.querySelectorAll('#popular .tabs a')) {
      setActive(link, (new URL(link.href).searchParams.get('platform') || '') === platform);
    }
  }

  // Поиск, фильтры и сортировка каталога.
  function queryNumber(params, name, fallback) {
    const text = (params.get(name) || '').replace(/\s/g, '');
    const value = Number(text);
    if (!text || !Number.isFinite(value)) return fallback;
    return value;
  }

  function matchesCompatibility(product, cms, php) {
    if (cms === 'wp67' && (product.Platform !== 'WordPress' || product.ID === 'lumen'))
      return false;
    if (cms === 'wp65' && (product.Platform !== 'WordPress' || product.CMS > '6.5')) return false;
    if (cms === 'jm5' && product.Platform !== 'Joomla') return false;
    if (cms === 'jm4' && (product.Platform !== 'Joomla' || product.CMS !== '4.4')) return false;
    return !php || product.PHP <= php;
  }

  function productCount(count) {
    let word = 'товаров';
    const last = count % 10;
    const ending = count % 100;
    if (ending < 11 || ending > 14) {
      if (last === 1) word = 'товар';
      else if (last >= 2 && last <= 4) word = 'товара';
    }
    return `${count} ${word}`;
  }

  function renderCatalog() {
    const params = new URLSearchParams(location.search);
    const platform = params.get('platform') || '';
    const query = (params.get('q') || '').trim();
    const words = query.toLocaleLowerCase('ru').split(/\s+/).filter(Boolean);
    const favorites = load('favorites', []);
    const favoriteView = params.get('favorites') === '1';
    let selectedTypes = params.getAll('type');
    if (!selectedTypes.length && params.get('filtered') !== '1')
      selectedTypes = Object.keys(productTypes);
    const min = queryNumber(params, 'min', 0);
    const max = queryNumber(params, 'max', Infinity);
    const stars = queryNumber(params, 'stars', 0);
    const price = params.get('price');
    const items = products.filter((product) => {
      if (favoriteView && !favorites.includes(product.ID)) return false;
      if (!favoriteView && !product.Catalog) return false;
      if (platform && product.Platform !== platform) return false;
      if (!selectedTypes.some((type) => productTypes[type] === product.Type)) return false;
      if (params.get('collection') && product.Category !== params.get('collection')) return false;
      const text = [
        product.Title,
        product.Author,
        product.Platform,
        product.Type,
        product.Short,
        product.Keywords,
      ]
        .join(' ')
        .toLocaleLowerCase('ru');
      if (!words.every((word) => text.includes(word))) return false;
      if (product.Price < min || product.Price > max || product.Rating < stars) return false;
      if (price === 'free' && product.Price !== 0) return false;
      if (price === 'under10' && product.Price > 10000) return false;
      if (price === 'mid' && (product.Price < 10000 || product.Price > 25000)) return false;
      if (params.get('support') === '1' && product.DocsOnly) return false;
      return matchesCompatibility(product, params.get('cms'), params.get('php'));
    });
    const sort = params.get('sort') || 'popular';
    items.sort((first, second) => {
      if (sort === 'rating') return second.Rating - first.Rating;
      if (sort === 'cheap') return first.Price - second.Price;
      if (sort === 'expensive') return second.Price - first.Price;
      return second.Sales - first.Sales;
    });
    const title = favoriteView ? 'Избранное' : 'Каталог';
    document.querySelector('.catalog-heading h1').textContent = title;
    document.querySelector('.catalog-heading .breadcrumbs span:last-child').textContent = title;
    let summary = `Найдено ${productCount(items.length)}`;
    if (query) summary += ` по запросу «${query}»`;
    document.querySelector('.catalog-heading .section-heading .flow p').textContent = summary;
    const results = document.querySelector('[data-catalog-results]');
    if (items.length) {
      results.innerHTML = '<div class="cards catalog-cards"></div>';
      renderCards(results.firstElementChild, items);
    } else {
      let message = 'Измените запрос или сбросьте часть фильтров.';
      if (favoriteView) message = 'Добавьте товары в избранное на их страницах.';
      results.innerHTML = /* HTML */ `
        <section class="panel section empty">
          <h2>Ничего не нашлось</h2>
          <p>${message}</p>
          <a class="button secondary" href="${pageURL('catalog')}">Весь каталог</a>
        </section>
      `;
    }
    const form = document.querySelector('#filters');
    if (favoriteView && !form.querySelector('input[name="favorites"]')) {
      form.insertAdjacentHTML('beforeend', '<input type="hidden" name="favorites" value="1">');
    }
    for (const field of form.elements) {
      if (!field.name || field.tagName === 'BUTTON') continue;
      if (field.name === 'type') field.checked = selectedTypes.includes(field.value);
      else if (field.type === 'radio' || field.type === 'checkbox')
        field.checked = field.value === (params.get(field.name) || '');
      else if (field.name === 'sort') field.value = sort;
      else if (field.name !== 'filtered') field.value = params.get(field.name) || '';
    }
    for (const field of form.querySelectorAll('input[name="type"]')) {
      field.closest('label').querySelector('small').textContent = products.filter(
        (product) =>
          product.Catalog &&
          product.Type === productTypes[field.value] &&
          (!platform || product.Platform === platform),
      ).length;
    }
    for (const group of document.querySelectorAll('[data-catalog-nav]')) {
      const key = group.dataset.catalogNav;
      group.hidden = key === 'collection' && favoriteView;
      for (const link of group.querySelectorAll('a')) {
        const value = new URL(link.href).searchParams.get(key) || '';
        const url = pageURL('catalog');
        url.search = params.toString();
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
        link.href = url;
        setActive(link, value === (params.get(key) || ''));
      }
    }
  }

  // Вкладки товара, галерея и лицензии.
  function renderProduct() {
    const product = findProduct(page.split('/')[1]);
    const params = new URLSearchParams(location.search);
    let tab = params.get('tab');
    let slide = params.get('slide');
    if (!['changelog', 'reviews', 'faq'].includes(tab)) tab = 'about';
    if (!['preview', 'integrations', 'preview-form'].includes(slide)) slide = 'editor';
    const description = document.querySelector('[data-product-content]');
    description.innerHTML = defaultDescription;
    if (tab !== 'about')
      description.innerHTML = document.querySelector(`template[data-tab="${tab}"]`).innerHTML;
    const gallery = document.querySelector('.gallery-stage');
    if (gallery) {
      let replacement = defaultGallery.cloneNode(true);
      if (slide !== 'editor')
        replacement = document
          .querySelector(`template[data-slide="${slide}"]`)
          .content.cloneNode(true);
      gallery.replaceWith(replacement);
    }
    const license = findLicense(product, params.get('license')) || product.Licenses[0];
    const selected = { license: license.ID, tab, slide };
    for (const link of document.querySelectorAll(
      '.licenses a, [data-license-links] a, a[data-license-link]',
    )) {
      const url = new URL(link.href);
      let key = 'slide';
      if (link.closest('#details')) key = 'tab';
      if (link.dataset.license) key = 'license';
      const value = link.dataset.license || url.searchParams.get(key);
      url.search = params.toString();
      url.searchParams.set('license', license.ID);
      url.searchParams.set(key, value);
      link.href = url;
      setActive(link, value === selected[key]);
    }
    document.querySelector('[data-license-summary]').textContent =
      `Лицензия «${license.Name}» · ${license.Note}`;
    document.querySelector('[data-license-price]').textContent = formatPrice(license.Price);
    document.querySelector('[data-buy-price]').textContent = formatPrice(license.Price);
    document.querySelector('input[name="license"]').value = license.ID;
    document.querySelector('[data-license-updates]').textContent =
      `Обновления — ${license.Updates}`;
    const support = document.querySelector('[data-license-support]');
    support.textContent = `Поддержка автора — ${license.Support}`;
    support.hidden = !license.Support;
    const favorite = load('favorites', []).includes(product.ID);
    const button = document.querySelector('.favorite-toggle');
    button.textContent = favorite ? '♥ В избранном' : '♡ В избранное';
    button.setAttribute('aria-pressed', String(favorite));
  }

  // Корзина и демонстрационные покупки.
  function cartRows() {
    return Object.entries(load('cart', {})).map(([id, license]) => ({ id, license }));
  }

  function orderRow(row, showRemove) {
    const product = findProduct(row.id);
    const license = findLicense(product, row.license);
    if (!license) return '';
    let button = '';
    if (showRemove)
      button = `<button type="button" class="button secondary" data-remove="${escapeHTML(row.id)}">Удалить</button>`;
    return /* HTML */ `
      <div class="order-row">
        <div>
          <a href="${pageURL(`product/${row.id}`)}"><b>${escapeHTML(product.Title)}</b></a>
          <p class="muted">${escapeHTML(license.Name)} · ${escapeHTML(license.Note)}</p>
        </div>
        <strong>${formatPrice(license.Price)}</strong>
        ${button}
      </div>
    `;
  }

  function renderOrders() {
    const isCart = page === 'cart';
    const title = isCart ? 'Корзина' : 'Мои покупки';
    const rows = isCart ? cartRows() : load('purchases', []);
    let total = 0;
    for (const row of rows) total += findLicense(findProduct(row.id), row.license)?.Price || 0;
    let content = '<p>Здесь пока пусто.</p>';
    if (rows.length)
      content = `<div class="order-list">${rows.map((row) => orderRow(row, isCart)).join('')}</div>`;
    if (isCart && rows.length)
      content += /* HTML */ `
        <p><strong>Итого · ${formatPrice(total)}</strong></p>
        <button type="button" class="button primary" data-checkout>Оформить демозаказ</button>
      `;
    document.querySelector('#content').innerHTML = /* HTML */ `
      <h1>${title}</h1>
      <p class="muted">
        Демонстрация: данные хранятся только в этом браузере. Оплата и выдача файлов отключены.
      </p>
      ${content}
      <div><a class="button secondary" href="${pageURL('catalog')}">В каталог</a></div>
    `;
  }

  function checkout() {
    if (!save('purchases', [...load('purchases', []), ...cartRows()])) return;
    if (save('cart', {})) location.assign(pageURL('purchases'));
  }

  function updateFollowButton(button, followed) {
    button.textContent = followed ? 'Вы подписаны' : 'Подписаться';
    button.setAttribute('aria-pressed', String(followed));
  }

  function submitShopForm(data, button) {
    const id = data.get('id');
    if (button.value === 'favorite') {
      if (toggleSelection('favorites', id) !== null) renderProduct();
      return;
    }
    if (button.value === 'follow') {
      const followed = toggleSelection('follows', id);
      if (followed !== null) updateFollowButton(button, followed);
      return;
    }
    if (!save('cart', { ...load('cart', {}), [id]: data.get('license') })) return;
    updateCartCount();
    if (button.value === 'buy') location.assign(pageURL('cart'));
    else showNotice('Товар добавлен в корзину.', document.querySelector('#purchase'));
  }

  // Формы кабинета. Пароли и файлы на сервер не отправляются.
  function handleSubmit(event) {
    const form = event.target;
    if (!form.dataset.demoForm) return;
    event.preventDefault();
    const data = new FormData(form);
    switch (form.dataset.demoForm) {
      case 'shop':
        submitShopForm(data, event.submitter || form.querySelector('button'));
        break;
      case 'login':
      case 'register':
        if (save('name', data.get('name') || 'Демо-пользователь'))
          location.assign(pageURL('seller'));
        break;
      case 'seller/products/new': {
        const draft = Object.fromEntries(
          [...data].filter(([, value]) => typeof value === 'string'),
        );
        if (save('draft', draft))
          showNotice(
            'Черновик сохранён в этом браузере. Отправка файлов и модерация в демоверсии недоступны.',
          );
        break;
      }
      case 'account':
        if (save('name', data.get('name'))) showNotice('Имя сохранено в этом браузере.');
        break;
      case 'logout':
        if (save('name', 'Демо-пользователь')) location.assign(pageURL());
        break;
      default:
        showNotice('В статической демоверсии отправка писем и работа сервера недоступны.');
    }
  }

  function restoreForms() {
    if (page === 'seller/products/new') {
      const draft = load('draft', {});
      for (const field of document.querySelector('.editor-form').elements) {
        if (!(field.name in draft) || field.type === 'file' || field.tagName === 'BUTTON') continue;
        if (field.type === 'checkbox' || field.type === 'radio')
          field.checked = field.value === draft[field.name];
        else field.value = draft[field.name];
      }
    }
    if (page === 'account')
      document.querySelector('input[name="name"]').value = load('name', 'Демо-пользователь');
    if (page === 'seller') {
      const draft = load('draft', null);
      if (draft)
        showNotice(
          `В этом браузере сохранён черновик «${draft.title || 'Без названия'}». Откройте «Новый товар», чтобы продолжить.`,
        );
    }
    for (const button of document.querySelectorAll('button[value="follow"]')) {
      const id = button.form.querySelector('input[name="id"]').value;
      updateFollowButton(button, load('follows', []).includes(id));
    }
  }

  // Обычные ссылки и GET-формы обрабатывает браузер.
  function renderPage() {
    if (page === 'home') renderHome();
    else if (page === 'catalog') renderCatalog();
    else if (page.startsWith('product/')) renderProduct();
    else if (page === 'cart' || page === 'purchases') renderOrders();
    updateCartCount();
  }

  document.addEventListener('submit', handleSubmit);
  document.addEventListener('change', (event) => {
    if (event.target.form?.id === 'filters') event.target.form.requestSubmit();
  });
  document.addEventListener('click', (event) => {
    const remove = event.target.closest('[data-remove]');
    if (remove) {
      const cart = load('cart', {});
      delete cart[remove.dataset.remove];
      if (save('cart', cart)) renderPage();
    }
    if (event.target.closest('[data-checkout]')) checkout();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      renderPage();
      restoreForms();
    }
  });
  renderPage();
  restoreForms();
})();
