import { BYPRODUCT_CATEGORIES, getByproductCategoryById } from '/shared/crops.js';
import { isValidCoordinates, sortByDistance } from '/shared/geo.js';
import { getUnitById } from '/shared/units.js';
import {
  collectListing,
  fetchListings,
  isAbortError,
  reportListing
} from './api.js';
import {
  buildDirectionsHref,
  buildTelHref,
  buildZaloHref,
  createEl,
  formatRemainingTime,
  formatViNumber,
  getBrowserStorage,
  getShortCodeReceipts,
  parseStrictInt,
  parseStrictNumber
} from './state.js';

const PAGE_SIZE = 24;

export function getAccessRoadLabel(road) {
  if (road === 'tricycle') {
    return 'Xe ba gác vào được (đường đan)';
  }
  if (road === 'tractor') {
    return 'Chỉ máy cày vào được (đường đất)';
  }
  return 'Xe tải vào tận nơi';
}

export function getAccessRoadShortLabel(road) {
  if (road === 'tricycle') {
    return 'Ba gác vào được';
  }
  if (road === 'tractor') {
    return 'Chỉ máy cày vào';
  }
  return 'Xe tải vào được';
}

export function getAccessRoadPillClass(road) {
  if (road === 'tricycle') {
    return 'pill pill-gray pill-road-tricycle';
  }
  if (road === 'tractor') {
    return 'pill pill-gray pill-road-tractor';
  }
  return 'pill pill-gray pill-road-truck';
}

export function getMoistureLabel(state) {
  if (state === 'humid') {
    return 'Hơi ẩm (cắt được 1–2 ngày)';
  }
  if (state === 'wet') {
    return 'Ướt mưa (hợp để ủ phân)';
  }
  return 'Khô ráo (vừa cắt, sạch)';
}

export function getMoistureShortLabel(state) {
  if (state === 'humid') {
    return 'Hơi ẩm';
  }
  if (state === 'wet') {
    return 'Ướt mưa';
  }
  return 'Khô ráo';
}

export function getMoisturePillClass(state) {
  if (state === 'humid') {
    return 'pill pill-gray pill-moisture-humid';
  }
  if (state === 'wet') {
    return 'pill pill-gray pill-moisture-wet';
  }
  return 'pill pill-gray pill-moisture-dry';
}

export function attachLeafletTileLayers(L, map, onTileOffline) {
  const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: 'OpenStreetMap'
  });
  const satellite = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{x}/{y}',
    {
      maxZoom: 19,
      attribution: 'Esri'
    }
  );

  let errorBurst = 0;
  let burstTimer = null;

  function handleTileError() {
    if (!globalThis.navigator?.onLine) {
      onTileOffline(true);
      return;
    }
    errorBurst += 1;
    if (errorBurst >= 2) {
      onTileOffline(true);
    }
    if (burstTimer === null) {
      burstTimer = setTimeout(() => {
        errorBurst = 0;
        burstTimer = null;
      }, 3000);
    }
  }

  function handleTileLoad() {
    errorBurst = 0;
    onTileOffline(false);
  }

  street.on('tileerror', handleTileError);
  satellite.on('tileerror', handleTileError);
  street.on('load', handleTileLoad);
  satellite.on('load', handleTileLoad);
  street.addTo(map);

  return {
    street,
    satellite,
    cleanup() {
      if (burstTimer !== null) {
        clearTimeout(burstTimer);
        burstTimer = null;
      }
      street.off('tileerror', handleTileError);
      satellite.off('tileerror', handleTileError);
      street.off('load', handleTileLoad);
      satellite.off('load', handleTileLoad);
    }
  };
}

function createCategoryPinIcon(L, categoryId, offerType) {
  const cat = getByproductCategoryById(categoryId) || getByproductCategoryById('phu-pham-khac');
  const pinEl = createEl('div', {
    className: 'map-pin',
    attrs: {
      'data-category': cat.id,
      'data-offer': offerType,
      'aria-label': `${cat.name} (${offerType === 'sell' ? 'Bán giá rẻ' : 'Cho miễn phí'})`
    }
  });
  pinEl.style.backgroundColor = cat.color;
  const iconSpan = createEl('span', { text: cat.icon });
  const badgeSpan = createEl('span', {
    className: `map-pin-offer ${offerType === 'sell' ? 'is-sell' : 'is-free'}`,
    text: offerType === 'sell' ? 'Bán' : '0đ'
  });
  pinEl.append(iconSpan, badgeSpan);
  return L.divIcon({
    className: 'map-pin-wrap',
    html: pinEl,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    popupAnchor: [0, -20]
  });
}

function formatQuantityHeadline(listing) {
  const unitObj = getUnitById(listing.rawUnit);
  const unitLabel = unitObj ? unitObj.shortLabel : listing.rawUnit;
  return `${formatViNumber(listing.rawQuantity)} ${unitLabel} (khoảng ${formatViNumber(listing.estimatedKg, 1)} kg)`;
}

function formatShortQuantity(listing) {
  const unitObj = getUnitById(listing.rawUnit);
  const unitLabel = unitObj ? unitObj.shortLabel : listing.rawUnit;
  return `${formatViNumber(listing.rawQuantity)} ${unitLabel}`;
}

function formatDistanceLabel(distanceKm) {
  if (typeof distanceKm !== 'number' || !Number.isFinite(distanceKm)) {
    return 'Chưa rõ khoảng cách';
  }
  return `Cách ${formatViNumber(distanceKm, 1)} km`;
}

const HONORIFICS = new Set(['cô', 'chú', 'anh', 'chị', 'bác', 'ông', 'bà', 'em', 'dì', 'cậu', 'thím', 'mợ', 'dượng']);
const AVATAR_TONES = ['#9E4A26', '#3B6B2F', '#8A5D3B', '#3F7A72', '#9A6B14', '#6B5A8A'];

function getNameInitial(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return '?';
  }
  const meaningful = words.length > 1 && HONORIFICS.has(words[0].toLowerCase()) ? words[1] : words[0];
  return meaningful.charAt(0).toUpperCase();
}

function getAvatarTone(name) {
  let hash = 0;
  for (const ch of String(name || '')) {
    hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function cleanLocationNote(note) {
  if (typeof note !== 'string') {
    return '';
  }
  return note.replace(/\s*\(Mã tin #\d+\)\s*$/i, '').trim();
}

export function createMapView({
  container,
  getRegion,
  onNavigatePost,
  onNavigateCalc,
  onNavigateImpact,
  onImpactChanged,
  onSearchSynced
}) {
  let viewMode = 'both';
  let layerMode = 'street';
  let sortMode = 'distance';
  let searchQuery = '';
  let filters = {
    category: 'all',
    offerType: 'all',
    radiusKm: 'all',
    quickDry: false,
    quickTruck: false
  };
  let originCoords = null;
  let originSource = 'region';
  let rawFetchedListings = [];
  let listings = [];
  let visibleCount = PAGE_SIZE;
  let loading = false;
  let errorMessage = '';
  let isOfflineError = false;
  let tileOffline = false;
  let selectedListing = null;
  let lastTriggerEl = null;
  let activeAbort = null;
  let gpsSeq = 0;
  let mounted = false;

  let mapInstance = null;
  let tileControl = null;
  let markerLayer = null;
  let originMarker = null;

  const kpiTotalCount = createEl('span', { className: 'mall-kpi-num', text: '…' });
  const kpiTotalTons = createEl('span', { className: 'mall-kpi-num', text: '…' });
  const kpiFreeCount = createEl('span', { className: 'mall-kpi-num sr-only', text: '' });
  const kpiCo2Saved = createEl('span', { className: 'mall-kpi-num', text: '…' });

  const heroMainBanner = createEl('div', { className: 'mall-hero-main' },
    createEl('div', { className: 'mall-hero-copy' },
      createEl('p', { className: 'hero-eyebrow', text: 'Xã Xuân Đường · Đồng Nai' }),
      createEl('h1', { id: 'heading-map', className: 'mall-hero-title' },
        'Rơm rạ, thân bắp dư ra — ',
        createEl('span', { className: 'hero-mark', text: 'có người cần.' })
      ),
      createEl('p', {
        className: 'mall-hero-desc',
        text: 'Nhà nào có phụ phẩm thì đăng lên. Ai nuôi bò, trồng nấm hay ủ phân thì gọi thẳng cho chủ ruộng, hẹn giờ đến lấy — không qua trung gian, nhiều tin cho không.'
      }),
      createEl('div', { className: 'mall-hero-cta-row' },
        createEl('button', {
          type: 'button',
          className: 'btn-mall-hero-primary',
          text: 'Xem tin gần tôi',
          onClick: () => {
            const catSection = document.getElementById('mall-all-listings-section');
            if (catSection) {
              catSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }
        }),
        createEl('button', {
          type: 'button',
          className: 'btn-mall-hero-secondary',
          text: 'Tôi có phụ phẩm',
          onClick: () => onNavigatePost()
        }),
        createEl('button', {
          type: 'button',
          className: 'btn-mall-hero-outline',
          text: 'Mở bản đồ',
          onClick: () => {
            setViewMode('both');
            const mapEl = document.getElementById('map-canvas');
            if (mapEl) {
              mapEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }
        })
      )
    ),
    createEl('div', { className: 'mall-kpi-strip' },
      createEl('div', { className: 'mall-kpi-box' },
        kpiTotalCount,
        createEl('span', { className: 'mall-kpi-label', text: 'tin đang chờ người lấy' })
      ),
      createEl('div', { className: 'mall-kpi-box' },
        kpiTotalTons,
        createEl('span', { className: 'mall-kpi-label', text: 'phụ phẩm các loại' })
      ),
      createEl('div', { className: 'mall-kpi-box' },
        kpiCo2Saved,
        createEl('span', { className: 'mall-kpi-label', text: 'CO₂ bớt thải nếu không đốt' })
      )
    ),
    kpiFreeCount
  );

  const liveSummaryBar = createEl('div', {
    className: 'live-summary-bar',
    text: 'Đang tải tin quanh Xuân Đường…'
  });

  const headerBlock = createEl('div', { className: 'mall-hero-wrapper' },
    heroMainBanner,
    liveSummaryBar
  );

  const categoryCountSpans = new Map();
  const byproductCardsRow = createEl('div', { className: 'byproduct-3d-carousel mall-category-grid' });

  const allCountSpan = createEl('span', { className: 'mall-cat-count', text: '' });
  categoryCountSpans.set('all', allCountSpan);
  const allByproductCard = createEl('button', {
    type: 'button',
    className: 'byproduct-3d-card is-active-3d',
    attrs: { 'data-category-id': 'all' },
    onClick: () => selectByproductFilter('all')
  },
    createEl('span', { className: 'byproduct-3d-icon is-all', attrs: { 'aria-hidden': 'true' } }),
    createEl('span', { className: 'byproduct-3d-name', text: 'Tất cả' }),
    allCountSpan
  );
  byproductCardsRow.appendChild(allByproductCard);

  for (const cat of BYPRODUCT_CATEGORIES) {
    const countSpan = createEl('span', { className: 'mall-cat-count', text: '0' });
    categoryCountSpans.set(cat.id, countSpan);
    const dot = createEl('span', { className: 'byproduct-3d-icon', attrs: { 'aria-hidden': 'true' } });
    dot.style.backgroundColor = cat.color;
    const card = createEl('button', {
      type: 'button',
      className: 'byproduct-3d-card',
      attrs: { 'data-category-id': cat.id },
      onClick: () => selectByproductFilter(cat.id)
    },
      dot,
      createEl('span', { className: 'byproduct-3d-name', text: cat.name }),
      countSpan
    );
    byproductCardsRow.appendChild(card);
  }

  const categoryDirectoryBlock = createEl('div', { className: 'mall-directory-block' }, byproductCardsRow);

  const flashSaleGrid = createEl('div', { className: 'mall-flash-grid' });
  const flashSaleSection = createEl('div', { className: 'surface-block mall-flash-section', attrs: { hidden: true } }, flashSaleGrid);

  function selectByproductFilter(catId) {
    filters.category = catId;
    categorySelect.value = catId;
    const allCards = byproductCardsRow.querySelectorAll('.byproduct-3d-card');
    for (const c of allCards) {
      c.classList.toggle('is-active-3d', c.getAttribute('data-category-id') === catId);
    }
    syncQuickFilterButtons();
    loadListings();
  }

  const btnBothMode = createEl('button', {
    type: 'button',
    className: 'seg-btn is-active',
    text: 'Cả hai',
    attrs: { 'aria-pressed': 'true' },
    onClick: () => setViewMode('both')
  });
  const btnListMode = createEl('button', {
    type: 'button',
    className: 'seg-btn',
    text: 'Danh sách',
    attrs: { 'aria-pressed': 'false' },
    onClick: () => setViewMode('list')
  });
  const btnMapMode = createEl('button', {
    type: 'button',
    className: 'seg-btn',
    text: 'Bản đồ',
    attrs: { 'aria-pressed': 'false' },
    onClick: () => setViewMode('map')
  });
  const modeToggleRow = createEl('div', { className: 'segmented-row segmented-row-3' }, btnBothMode, btnListMode, btnMapMode);

  const categorySelect = createEl('select', {
    id: 'map-filter-category',
    className: 'select-input',
    attrs: { 'aria-label': 'Lọc theo loại phụ phẩm' }
  });
  categorySelect.appendChild(createEl('option', { text: 'Tất cả các loại', attrs: { value: 'all' } }));
  for (const cat of BYPRODUCT_CATEGORIES) {
    categorySelect.appendChild(createEl('option', {
      text: cat.name,
      attrs: { value: cat.id }
    }));
  }

  const offerSelect = createEl('select', {
    id: 'map-filter-offer',
    className: 'select-input',
    attrs: { 'aria-label': 'Lọc theo hình thức cho hoặc bán' }
  });
  offerSelect.append(
    createEl('option', { text: 'Cho không lẫn bán rẻ', attrs: { value: 'all' } }),
    createEl('option', { text: 'Chỉ tin cho không', attrs: { value: 'free' } }),
    createEl('option', { text: 'Chỉ tin bán rẻ', attrs: { value: 'sell' } })
  );

  const radiusSelect = createEl('select', {
    id: 'map-filter-radius',
    className: 'select-input',
    attrs: { 'aria-label': 'Lọc theo bán kính' }
  });
  for (const opt of [
    ['all', 'Không giới hạn'],
    ['3', 'Trong 3 km'],
    ['5', 'Trong 5 km'],
    ['10', 'Trong 10 km'],
    ['20', 'Trong 20 km']
  ]) {
    radiusSelect.appendChild(createEl('option', { text: opt[1], attrs: { value: opt[0] } }));
  }

  const filtersContainer = createEl('div', { className: 'filter-grid filter-grid-map' },
    createEl('div', { className: 'field-group' },
      createEl('label', { className: 'field-label', text: 'Loại phụ phẩm', attrs: { for: 'map-filter-category' } }),
      categorySelect
    ),
    createEl('div', { className: 'field-group' },
      createEl('label', { className: 'field-label', text: 'Hình thức', attrs: { for: 'map-filter-offer' } }),
      offerSelect
    ),
    createEl('div', { className: 'field-group' },
      createEl('label', { className: 'field-label', text: 'Bán kính', attrs: { for: 'map-filter-radius' } }),
      radiusSelect
    )
  );

  const btnLocateMe = createEl('button', {
    type: 'button',
    className: 'btn btn-secondary',
    text: 'Về vị trí tôi',
    onClick: () => requestGpsLocation()
  });
  const btnLayerToggle = createEl('button', {
    type: 'button',
    className: 'btn btn-secondary',
    text: 'Ảnh vệ tinh',
    onClick: () => toggleMapLayer()
  });
  const communeSelect = createEl('select', {
    id: 'map-commune-select',
    className: 'select-input',
    attrs: { 'aria-label': 'Chọn điểm tham chiếu theo xã hoặc phường' }
  });
  const gpsStatusEl = createEl('p', { className: 'field-hint', attrs: { hidden: true } });
  const tileNoticeEl = createEl('div', {
    className: 'notice-box notice-amber',
    text: 'Mạng yếu nên chưa tải được nền bản đồ. Ghim và danh sách tin vẫn xem được bình thường.',
    attrs: { hidden: true }
  });

  const filterDetails = createEl('details', { id: 'map-filter-details', className: 'inline-details' },
    createEl('summary', { id: 'map-filter-summary', text: 'Lọc kỹ hơn: hình thức, bán kính, ấp' }),
    filtersContainer,
    createEl('div', { className: 'field-group' },
      createEl('label', {
        className: 'field-label',
        text: 'Tính khoảng cách từ ấp nào? (khi không bật GPS)',
        attrs: { for: 'map-commune-select' }
      }),
      communeSelect
    )
  );

  const quickFreeBtn = createEl('button', {
    type: 'button',
    className: 'quick-filter-chip',
    text: 'Cho không',
    attrs: { 'aria-pressed': 'false' },
    onClick: () => {
      filters.offerType = filters.offerType === 'free' ? 'all' : 'free';
      offerSelect.value = filters.offerType;
      syncQuickFilterButtons();
      loadListings();
    }
  });

  const quickSellBtn = createEl('button', {
    type: 'button',
    className: 'quick-filter-chip',
    text: 'Bán rẻ',
    attrs: { 'aria-pressed': 'false' },
    onClick: () => {
      filters.offerType = filters.offerType === 'sell' ? 'all' : 'sell';
      offerSelect.value = filters.offerType;
      syncQuickFilterButtons();
      loadListings();
    }
  });

  const quickDryBtn = createEl('button', {
    type: 'button',
    className: 'quick-filter-chip',
    text: 'Khô ráo',
    attrs: { 'aria-pressed': 'false' },
    onClick: () => {
      filters.quickDry = !filters.quickDry;
      syncQuickFilterButtons();
      applyClientFiltersAndRender();
    }
  });

  const quickTruckBtn = createEl('button', {
    type: 'button',
    className: 'quick-filter-chip',
    text: 'Xe tải vào được',
    attrs: { 'aria-pressed': 'false' },
    onClick: () => {
      filters.quickTruck = !filters.quickTruck;
      syncQuickFilterButtons();
      applyClientFiltersAndRender();
    }
  });

  const quickResetBtn = createEl('button', {
    type: 'button',
    className: 'quick-filter-chip quick-filter-reset',
    text: 'Bỏ lọc',
    attrs: { hidden: true },
    onClick: () => resetAllFilters()
  });

  function syncQuickFilterButtons() {
    const isFree = filters.offerType === 'free';
    const isSell = filters.offerType === 'sell';
    quickFreeBtn.classList.toggle('is-active', isFree);
    quickFreeBtn.setAttribute('aria-pressed', String(isFree));
    quickSellBtn.classList.toggle('is-active', isSell);
    quickSellBtn.setAttribute('aria-pressed', String(isSell));
    quickDryBtn.classList.toggle('is-active', filters.quickDry);
    quickDryBtn.setAttribute('aria-pressed', String(filters.quickDry));
    quickTruckBtn.classList.toggle('is-active', filters.quickTruck);
    quickTruckBtn.setAttribute('aria-pressed', String(filters.quickTruck));
    const hasAny =
      filters.category !== 'all' ||
      filters.offerType !== 'all' ||
      filters.radiusKm !== 'all' ||
      filters.quickDry ||
      filters.quickTruck ||
      searchQuery.trim() !== '';
    quickResetBtn.hidden = !hasAny;
  }

  function resetAllFilters() {
    filters = { category: 'all', offerType: 'all', radiusKm: 'all', quickDry: false, quickTruck: false };
    searchQuery = '';
    localSearchInput.value = '';
    if (typeof onSearchSynced === 'function') {
      onSearchSynced('');
    }
    categorySelect.value = 'all';
    offerSelect.value = 'all';
    radiusSelect.value = 'all';
    const allCards = byproductCardsRow.querySelectorAll('.byproduct-3d-card');
    for (const c of allCards) {
      c.classList.toggle('is-active-3d', c.getAttribute('data-category-id') === 'all');
    }
    syncQuickFilterButtons();
    loadListings();
  }

  const quickFilterRow = createEl('div', { className: 'quick-filter-row' },
    quickFreeBtn,
    quickSellBtn,
    quickDryBtn,
    quickTruckBtn,
    quickResetBtn
  );

  const localSearchInput = createEl('input', {
    id: 'mall-catalog-search',
    className: 'text-input mall-catalog-search-input',
    type: 'search',
    attrs: {
      placeholder: 'Gõ tên ấp, loại phụ phẩm hoặc tên chủ ruộng…',
      'aria-label': 'Tìm trong các tin đang mở'
    }
  });
  localSearchInput.addEventListener('input', () => {
    searchQuery = localSearchInput.value;
    if (typeof onSearchSynced === 'function') {
      onSearchSynced(searchQuery);
    }
    syncQuickFilterButtons();
    applyClientFiltersAndRender();
  });

  const sortButtons = new Map();
  const sortBarRow = createEl('div', { className: 'mall-sort-bar' },
    createEl('span', { className: 'mall-sort-label', text: 'Xếp theo' })
  );
  for (const [sId, sLabel] of [
    ['distance', 'Gần nhất'],
    ['newest', 'Mới đăng'],
    ['urgent', 'Sắp hết hạn'],
    ['qty_desc', 'Nhiều nhất'],
    ['free_first', 'Cho không trước']
  ]) {
    const sBtn = createEl('button', {
      type: 'button',
      className: `mall-sort-btn ${sortMode === sId ? 'is-active' : ''}`,
      text: sLabel,
      onClick: () => {
        sortMode = sId;
        for (const [id, b] of sortButtons.entries()) {
          b.classList.toggle('is-active', id === sId);
        }
        applyClientFiltersAndRender();
      }
    });
    sortButtons.set(sId, sBtn);
    sortBarRow.appendChild(sBtn);
  }

  const toolbarBlock = createEl('div', { className: 'surface-block toolbar-3d-block' },
    localSearchInput,
    categoryDirectoryBlock,
    quickFilterRow,
    sortBarRow,
    filterDetails,
    createEl('div', { className: 'mall-toolbar-top' },
      modeToggleRow,
      createEl('div', { className: 'map-toolbar' }, btnLocateMe)
    ),
    gpsStatusEl
  );

  const feedbackBox = createEl('div', { className: 'notice-box', attrs: { hidden: true, role: 'status' } });

  const mapStage = createEl('div', { className: 'surface-block mall-map-stage' });
  const mapStageHeader = createEl('div', { className: 'mall-section-header' },
    createEl('div', {},
      createEl('h2', { className: 'mall-section-title', text: 'Trên bản đồ' }),
      createEl('p', { className: 'mall-section-sub', text: 'Bấm vào ghim để xem ai đang có gì.' })
    ),
    createEl('div', { className: 'map-toolbar' }, btnLayerToggle)
  );
  const mapCanvas = createEl('div', { id: 'map-canvas', className: 'map-canvas', attrs: { 'aria-label': 'Bản đồ vị trí phụ phẩm' } });
  const mapLegend = createEl('div', { className: 'map-legend' },
    createEl('span', { className: 'legend-item' },
      createEl('span', { className: 'legend-dot legend-dot-free' }),
      createEl('span', { text: 'Cho không' })
    ),
    createEl('span', { className: 'legend-item' },
      createEl('span', { className: 'legend-dot legend-dot-sell' }),
      createEl('span', { text: 'Bán rẻ' })
    ),
    createEl('span', { className: 'legend-item' },
      createEl('span', { className: 'legend-dot legend-dot-origin' }),
      createEl('span', { text: 'Chỗ bạn đang đứng' })
    )
  );
  const mapCountEl = createEl('p', { className: 'field-hint' });
  mapStage.append(mapStageHeader, tileNoticeEl, mapCanvas, mapLegend, mapCountEl);

  const catalogCountBadge = createEl('span', { className: 'mall-catalog-count-badge', text: '0 tin' });
  const catalogGridHost = createEl('div');
  const listStage = createEl('div', { id: 'mall-all-listings-section', className: 'surface-block mall-catalog-stage' },
    createEl('div', { className: 'mall-catalog-header' },
      createEl('div', {},
        createEl('h2', { className: 'mall-section-title', text: 'Tin mới quanh đây' }),
        createEl('p', { className: 'mall-section-sub', text: 'Ưng tin nào thì gọi chủ ruộng, hỏi đường xe vào rồi hẹn giờ lấy.' })
      ),
      catalogCountBadge
    ),
    catalogGridHost
  );

  const stateBox = createEl('div', { className: 'surface-block', attrs: { hidden: true } });

  const sheetBackdrop = createEl('div', {
    className: 'sheet-backdrop',
    attrs: { hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-listing-title' }
  });
  const sheetPanel = createEl('div', { className: 'sheet-panel' });
  sheetBackdrop.appendChild(sheetPanel);

  sheetBackdrop.addEventListener('click', (event) => {
    if (event.target === sheetBackdrop) {
      closeDetailSheet();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && selectedListing !== null) {
      closeDetailSheet();
    }
  });

  const resultsLayout = createEl('div', { className: 'results-layout' }, listStage, mapStage);

  container.append(
    headerBlock,
    feedbackBox,
    toolbarBlock,
    stateBox,
    resultsLayout,
    sheetBackdrop
  );

  function getEffectiveOrigin() {
    if (originCoords && isValidCoordinates(originCoords.lat, originCoords.lng)) {
      return originCoords;
    }
    const region = getRegion();
    return { lat: region.center[0], lng: region.center[1] };
  }

  function syncCommuneOptions() {
    const region = getRegion();
    communeSelect.replaceChildren();
    communeSelect.appendChild(createEl('option', {
      text: `Trung tâm ${region.shortName}`,
      attrs: { value: '' }
    }));
    region.communes.forEach((commune, idx) => {
      communeSelect.appendChild(createEl('option', {
        text: commune.name,
        attrs: { value: String(idx) }
      }));
    });
  }

  function setViewMode(mode) {
    viewMode = mode === 'list' ? 'list' : mode === 'map' ? 'map' : 'both';
    btnBothMode.classList.toggle('is-active', viewMode === 'both');
    btnBothMode.setAttribute('aria-pressed', viewMode === 'both' ? 'true' : 'false');
    btnListMode.classList.toggle('is-active', viewMode === 'list');
    btnListMode.setAttribute('aria-pressed', viewMode === 'list' ? 'true' : 'false');
    btnMapMode.classList.toggle('is-active', viewMode === 'map');
    btnMapMode.setAttribute('aria-pressed', viewMode === 'map' ? 'true' : 'false');

    mapStage.hidden = viewMode === 'list';
    listStage.hidden = viewMode === 'map';
    resultsLayout.classList.toggle('is-single', viewMode !== 'both');

    if (viewMode !== 'list') {
      ensureMapInitialized();
      if (mapInstance) {
        setTimeout(() => {
          mapInstance.invalidateSize();
          renderMapMarkers();
        }, 50);
      }
    }
    if (viewMode !== 'map') {
      renderListItems();
    }
  }

  function toggleMapLayer() {
    if (!mapInstance || !tileControl) {
      return;
    }
    if (layerMode === 'street') {
      mapInstance.removeLayer(tileControl.street);
      tileControl.satellite.addTo(mapInstance);
      layerMode = 'satellite';
      btnLayerToggle.textContent = 'Bản đồ đường';
    } else {
      mapInstance.removeLayer(tileControl.satellite);
      tileControl.street.addTo(mapInstance);
      layerMode = 'street';
      btnLayerToggle.textContent = 'Ảnh vệ tinh';
    }
  }

  function ensureMapInitialized() {
    if (mapInstance || !globalThis.L) {
      return;
    }
    const L = globalThis.L;
    const origin = getEffectiveOrigin();
    const region = getRegion();
    mapInstance = L.map(mapCanvas).setView([origin.lat, origin.lng], region.defaultZoom);
    tileControl = attachLeafletTileLayers(L, mapInstance, (isOff) => {
      tileOffline = isOff;
      tileNoticeEl.hidden = !tileOffline;
    });
    markerLayer = L.layerGroup().addTo(mapInstance);
    if (!globalThis.navigator?.onLine) {
      tileOffline = true;
      tileNoticeEl.hidden = false;
    }
  }

  function focusListingOnMap(item) {
    if (!isValidCoordinates(item.lat, item.lng)) {
      return;
    }
    if (viewMode === 'list') {
      setViewMode('both');
    }
    ensureMapInitialized();
    if (mapInstance) {
      mapInstance.setView([item.lat, item.lng], 15);
      mapCanvas.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function renderMapMarkers() {
    if (!globalThis.L) {
      mapCountEl.textContent = `Có ${listings.length} tin đang mở.`;
      return;
    }
    ensureMapInitialized();
    if (!mapInstance || !markerLayer) {
      return;
    }
    const L = globalThis.L;
    markerLayer.clearLayers();
    const origin = getEffectiveOrigin();
    if (originMarker) {
      mapInstance.removeLayer(originMarker);
      originMarker = null;
    }
    if (originSource === 'gps' || originSource === 'commune') {
      originMarker = L.circleMarker([origin.lat, origin.lng], {
        radius: 8,
        color: '#122017',
        fillColor: '#146C38',
        fillOpacity: 0.9,
        weight: 2
      }).addTo(mapInstance);
    }

    for (const item of listings) {
      if (!isValidCoordinates(item.lat, item.lng)) {
        continue;
      }
      const cat = getByproductCategoryById(item.category) || getByproductCategoryById('phu-pham-khac');
      const marker = L.marker([item.lat, item.lng], {
        icon: createCategoryPinIcon(L, item.category, item.offerType)
      });

      const popupEl = createEl('div', { className: 'popup-card' },
        createEl('p', { className: 'popup-title', text: `${cat.name} · ${formatShortQuantity(item)}` }),
        createEl('p', { className: 'popup-meta', text: formatQuantityHeadline(item) }),
        createEl('p', {
          className: 'popup-meta',
          text: `${item.offerType === 'sell' ? (item.priceNote || 'Bán rẻ') : 'Cho không'} · ${formatDistanceLabel(item.distanceKm)}`
        }),
        createEl('p', {
          className: 'popup-meta',
          text: `${getAccessRoadShortLabel(item.accessRoad)} · ${getMoistureShortLabel(item.moistureState)}`
        })
      );
      if (item.locationNote) {
        popupEl.appendChild(createEl('p', { className: 'popup-meta', text: item.locationNote }));
      }
      popupEl.appendChild(createEl('button', {
        type: 'button',
        className: 'btn btn-secondary',
        text: 'Xem chi tiết',
        onClick: (ev) => openDetailSheet(item, ev.currentTarget)
      }));

      marker.bindPopup(popupEl);
      marker.addTo(markerLayer);
    }

    mapCountEl.textContent = `${listings.length} điểm đang hiện trên bản đồ.`;
  }

  function renderFlashSaleItems() {
    flashSaleSection.hidden = true;
    flashSaleGrid.replaceChildren();
  }

  function createMarketplaceProductCard(item) {
    const cat = getByproductCategoryById(item.category) || getByproductCategoryById('phu-pham-khac');
    const isFree = item.offerType === 'free';
    const remainingMs = (item.expiresAt || 0) - Date.now();
    const isUrgent = remainingMs > 0 && remainingMs <= 2 * 86_400_000;

    const catDot = createEl('span', { className: 'cat-dot', attrs: { 'aria-hidden': 'true' } });
    catDot.style.backgroundColor = cat.color;
    const head = createEl('div', { className: 'card-head' },
      createEl('span', { className: 'cat-tag' }, catDot, cat.name),
      createEl('span', { className: 'card-distance', text: formatDistanceLabel(item.distanceKm) })
    );

    const kgText = `≈ ${formatViNumber(item.estimatedKg, 0)} kg`;
    const titleText = item.rawUnit === 'kg'
      ? `${formatViNumber(item.estimatedKg, 0)} kg ${cat.name.toLowerCase()}`
      : `${formatShortQuantity(item)} ${cat.name.toLowerCase()}`;

    const priceEl = isFree
      ? createEl('p', { className: 'mall-price-main is-free' },
        'Cho không',
        createEl('span', { className: 'mall-price-sub', text: ' · tự đến dọn' })
      )
      : createEl('p', { className: 'mall-price-main is-sell', text: item.priceNote ? item.priceNote : 'Bán rẻ, gọi hỏi giá' });

    const facts = createEl('ul', { className: 'card-facts listing-badges-row', attrs: { 'aria-label': 'Điều kiện lấy hàng' } },
      createEl('li', { text: getAccessRoadShortLabel(item.accessRoad) }),
      createEl('li', { text: getMoistureShortLabel(item.moistureState) })
    );
    if (isUrgent) {
      facts.appendChild(createEl('li', { className: 'is-warn', text: 'Cần dọn gấp' }));
    }

    const cleanedLoc = cleanLocationNote(item.locationNote) || 'Xã Xuân Đường';

    const actions = createEl('div', { className: 'listing-actions mall-card-actions' });
    const telHref = buildTelHref(item.contactPhone);
    if (telHref) {
      actions.appendChild(createEl('a', {
        className: 'btn btn-primary mall-btn-call',
        text: 'Gọi chủ ruộng',
        attrs: { href: telHref }
      }));
    }
    actions.appendChild(createEl('button', {
      type: 'button',
      className: 'btn btn-secondary mall-btn-detail',
      text: 'Chi tiết',
      onClick: (ev) => openDetailSheet(item, ev.currentTarget)
    }));
    actions.appendChild(createEl('button', {
      type: 'button',
      className: 'btn btn-secondary mall-btn-pin',
      text: 'Xem chỗ',
      attrs: { 'aria-label': 'Xem vị trí tin này trên bản đồ', title: 'Xem vị trí trên bản đồ' },
      onClick: () => focusListingOnMap(item)
    }));

    const avatar = createEl('span', {
      className: 'mall-seller-avatar',
      text: getNameInitial(item.contactName),
      attrs: { 'aria-hidden': 'true' }
    });
    avatar.style.backgroundColor = getAvatarTone(item.contactName);

    const sellerName = createEl('span', { className: 'mall-seller-name', text: item.contactName || 'Chủ ruộng' });
    if (item.isProxyPost) {
      sellerName.appendChild(createEl('span', { className: 'mall-seller-proxy', text: 'được người quen đăng giúp' }));
    }

    const card = createEl('article', { className: `divider-row listing-card-3tier mall-product-card${isUrgent ? ' is-urgent' : ''}` },
      head,
      createEl('div', { className: 'listing-top' },
        createEl('h3', { className: 'card-title listing-category', text: titleText }),
        item.rawUnit === 'kg' ? null : createEl('span', { className: 'card-kg', text: kgText })
      ),
      priceEl,
      createEl('p', { className: 'listing-Hero-qty sr-only', text: formatQuantityHeadline(item) }),
      facts,
      createEl('p', {
        className: 'listing-meta-line mall-card-location',
        text: `${cleanedLoc} · ${formatRemainingTime(item.expiresAt)}`
      }),
      createEl('div', { className: 'mall-seller-row' }, avatar, sellerName),
      actions
    );
    return card;
  }

  function renderListItems() {
    catalogGridHost.replaceChildren();
    catalogCountBadge.textContent = `${listings.length} tin`;

    if (loading || errorMessage || listings.length === 0) {
      return;
    }
    const wrapper = createEl('div', { className: 'mall-product-grid divider-list' });
    const slice = listings.slice(0, visibleCount);
    for (const item of slice) {
      wrapper.appendChild(createMarketplaceProductCard(item));
    }
    catalogGridHost.appendChild(wrapper);

    if (listings.length > visibleCount) {
      catalogGridHost.appendChild(createEl('div', { className: 'mall-load-more-wrap' },
        createEl('button', {
          type: 'button',
          className: 'btn btn-primary mall-load-more-btn',
          text: `Xem thêm ${Math.min(PAGE_SIZE, listings.length - visibleCount)} tin nữa (còn ${listings.length - visibleCount})`,
          onClick: () => {
            visibleCount += PAGE_SIZE;
            renderListItems();
          }
        })
      ));
    }
  }

  function renderStateBox() {
    stateBox.replaceChildren();
    if (loading) {
      stateBox.hidden = false;
      stateBox.appendChild(createEl('p', {
        className: 'field-hint',
        text: 'Đang tải tin, bà con chờ chút…'
      }));
      return;
    }
    if (errorMessage) {
      stateBox.hidden = false;
      stateBox.appendChild(createEl('div', { className: 'notice-box notice-red', text: errorMessage }));
      const actions = createEl('div', { className: 'row-inline' },
        createEl('button', {
          type: 'button',
          className: 'btn btn-inline-primary',
          text: 'Thử lại',
          onClick: () => loadListings()
        })
      );
      if (isOfflineError || !globalThis.navigator?.onLine) {
        actions.appendChild(createEl('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: 'Mở Công cụ tính giá',
          onClick: () => onNavigateCalc()
        }));
      }
      stateBox.appendChild(actions);
      return;
    }
    if (listings.length === 0) {
      stateBox.hidden = false;
      const hasFilter =
        filters.category !== 'all' ||
        filters.offerType !== 'all' ||
        filters.radiusKm !== 'all' ||
        filters.quickDry ||
        filters.quickTruck ||
        searchQuery.trim() !== '';
      stateBox.appendChild(createEl('p', {
        text: hasFilter
          ? 'Chưa thấy tin nào khớp. Thử bỏ bớt bộ lọc hoặc gõ từ khác xem.'
          : 'Quanh đây chưa có ai đăng tin. Nhà mình có phụ phẩm thì đăng tin đầu tiên nhé.'
      }));
      const actions = createEl('div', { className: 'row-inline' });
      if (hasFilter) {
        actions.appendChild(createEl('button', {
          type: 'button',
          className: 'btn btn-secondary',
          text: 'Bỏ lọc, xem tất cả',
          onClick: () => resetAllFilters()
        }));
      }
      actions.appendChild(createEl('button', {
        type: 'button',
        className: 'btn btn-inline-primary',
        text: 'Đăng tin',
        onClick: () => onNavigatePost()
      }));
      stateBox.appendChild(actions);
      return;
    }
    stateBox.hidden = true;
  }

  function showActionFeedback(message, kind = 'green') {
    feedbackBox.className = `notice-box ${kind === 'red' ? 'notice-red' : 'notice-green'}`;
    feedbackBox.textContent = message;
    feedbackBox.hidden = false;
  }

  function closeDetailSheet() {
    selectedListing = null;
    sheetBackdrop.hidden = true;
    sheetPanel.replaceChildren();
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus();
    }
    lastTriggerEl = null;
  }

  function openDetailSheet(listing, triggerEl) {
    selectedListing = listing;
    lastTriggerEl = triggerEl || document.activeElement;
    sheetPanel.replaceChildren();

    const cat = getByproductCategoryById(listing.category) || getByproductCategoryById('phu-pham-khac');
    const closeBtn = createEl('button', {
      type: 'button',
      className: 'btn btn-secondary sheet-close-btn',
      text: 'Đóng',
      attrs: { 'aria-label': 'Đóng chi tiết tin đăng' },
      onClick: () => closeDetailSheet()
    });

    const header = createEl('div', { className: 'sheet-header' },
      createEl('div', {},
        createEl('h2', { id: 'sheet-listing-title', className: 'section-heading', text: cat.name }),
        createEl('span', {
          className: `pill ${listing.offerType === 'sell' ? 'pill-sell' : 'pill-green'}`,
          text: listing.offerType === 'sell' ? 'Bán rẻ tại ruộng' : 'Cho không, tự đến dọn'
        }),
        createEl('span', { className: 'field-hint', text: ` Mã tin #${listing.id}` })
      ),
      closeBtn
    );

    const detailsBlock = createEl('div', { className: 'sheet-section' },
      createEl('p', { className: 'listing-hero-qty', text: formatQuantityHeadline(listing) }),
      createEl('p', {
        className: 'listing-meta-line',
        text: `${formatDistanceLabel(listing.distanceKm)} · ${formatRemainingTime(listing.expiresAt)}`
      }),
      createEl('div', { className: 'row-inline' },
        createEl('span', { className: getAccessRoadPillClass(listing.accessRoad), text: getAccessRoadLabel(listing.accessRoad) }),
        createEl('span', { className: getMoisturePillClass(listing.moistureState), text: getMoistureLabel(listing.moistureState) })
      ),
      createEl('p', {
        className: 'listing-note',
        text: `Người đăng: ${listing.contactName}${listing.isProxyPost ? ' (được đăng giúp)' : ''}`
      })
    );
    if (listing.priceNote) {
      detailsBlock.appendChild(createEl('p', { className: 'listing-note', text: `Giá: ${listing.priceNote}` }));
    }
    if (listing.locationNote) {
      detailsBlock.appendChild(createEl('p', { className: 'listing-note', text: `Chỗ lấy: ${cleanLocationNote(listing.locationNote)}` }));
    }
    if (listing.rawVoiceText) {
      detailsBlock.appendChild(createEl('p', { className: 'field-hint', text: `Lời người đăng: “${listing.rawVoiceText}”` }));
    }

    const connectActions = createEl('div', { className: 'action-stack' });
    const isCollected = listing.status === 'collected';

    if (isCollected) {
      const collectedTimeStr = listing.collectedAt
        ? new Date(listing.collectedAt).toLocaleDateString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
        : 'gần đây';
      connectActions.appendChild(createEl('div', {
        className: 'notice-box notice-green',
        text: `Đã có người đến lấy xong lúc ${collectedTimeStr}. Cảm ơn bà con!`
      }));
    } else {
      const telHref = buildTelHref(listing.contactPhone);
      if (telHref) {
        connectActions.appendChild(createEl('a', {
          className: 'btn btn-primary',
          text: `Gọi ${listing.contactPhone}`,
          attrs: { href: telHref }
        }));
      }
      const zaloAndDirRow = createEl('div', { className: 'row-inline' });
      const zaloHref = buildZaloHref(listing.contactPhone);
      if (zaloHref) {
        zaloAndDirRow.appendChild(createEl('a', {
          className: 'btn btn-secondary',
          text: 'Nhắn Zalo',
          attrs: { href: zaloHref, target: '_blank', rel: 'noopener noreferrer' }
        }));
      }
      const dirHref = buildDirectionsHref(listing.lat, listing.lng);
      if (dirHref) {
        zaloAndDirRow.appendChild(createEl('a', {
          className: 'btn btn-secondary',
          text: 'Chỉ đường',
          attrs: { href: dirHref, target: '_blank', rel: 'noopener noreferrer' }
        }));
      }
      if (zaloAndDirRow.childNodes.length > 0) {
        connectActions.appendChild(zaloAndDirRow);
      }
    }

    const sheetNotice = createEl('div', { className: 'notice-box', attrs: { hidden: true, role: 'status' } });
    const savedReceipts = getShortCodeReceipts(getBrowserStorage());
    const matchedReceipt = savedReceipts.find((r) => Number(r.id) === Number(listing.id));

    const codeInput = createEl('input', {
      id: 'collect-short-code',
      className: 'text-input',
      type: 'text',
      attrs: { maxlength: '4', autocomplete: 'off', placeholder: 'Nhập 4 ký tự (VD: 7K4P)' }
    });
    if (matchedReceipt && matchedReceipt.shortCode) {
      codeInput.value = matchedReceipt.shortCode;
    }
    const kgInput = createEl('input', {
      id: 'collect-actual-kg',
      className: 'text-input',
      type: 'text',
      attrs: { inputmode: 'decimal', value: String(listing.estimatedKg) }
    });
    kgInput.value = String(listing.estimatedKg);

    const collectSubmitBtn = createEl('button', {
      type: 'submit',
      className: 'btn btn-primary',
      text: matchedReceipt ? 'Ruộng tôi đã dọn xong' : 'Xác nhận đã lấy xong'
    });

    const collectForm = createEl('form', { className: 'sheet-section' },
      createEl('h3', { className: 'section-heading', text: 'Đã lấy hàng xong?' }),
      createEl('p', {
        className: 'field-hint',
        text: matchedReceipt
          ? 'Máy này là máy đã đăng tin, mã 4 ký tự đã điền sẵn. Bấm một lần là tin được đóng lại.'
          : 'Hỏi chủ ruộng mã 4 ký tự, rồi ghi số ký thực tế đã chở đi.'
      }),
      createEl('div', { className: 'field-group' },
        createEl('label', { className: 'field-label', text: 'Mã xác nhận 4 ký tự', attrs: { for: 'collect-short-code' } }),
        codeInput
      ),
      createEl('div', { className: 'field-group' },
        createEl('label', { className: 'field-label', text: 'Khối lượng thu gom thực tế (kg)', attrs: { for: 'collect-actual-kg' } }),
        kgInput
      ),
      sheetNotice,
      collectSubmitBtn
    );

    collectForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (collectSubmitBtn.disabled) {
        return;
      }
      const shortCode = codeInput.value.trim().toUpperCase();
      const parsedKg = parseStrictNumber(kgInput.value);
      if (shortCode.length !== 4) {
        sheetNotice.className = 'notice-box notice-red';
        sheetNotice.textContent = 'Vui lòng nhập đủ 4 ký tự mã xác nhận.';
        sheetNotice.hidden = false;
        return;
      }
      if (parsedKg === null || parsedKg <= 0) {
        sheetNotice.className = 'notice-box notice-red';
        sheetNotice.textContent = 'Khối lượng thu gom thực tế phải là số dương hợp lệ.';
        sheetNotice.hidden = false;
        return;
      }

      collectSubmitBtn.disabled = true;
      sheetNotice.hidden = true;
      try {
        await collectListing(listing.id, {
          shortCode,
          actualKgCollected: parsedKg
        });
        closeDetailSheet();
        showActionFeedback(`Xong! Đã ghi nhận ${formatViNumber(parsedKg, 1)} kg được lấy đi thay vì đem đốt.`, 'green');
        onImpactChanged();
        await loadListings();
      } catch (err) {
        sheetNotice.className = 'notice-box notice-red';
        sheetNotice.textContent = err?.message || 'Không thể xác nhận thu gom lúc này.';
        sheetNotice.hidden = false;
      } finally {
        collectSubmitBtn.disabled = false;
      }
    });

    const reportBtn = createEl('button', {
      type: 'button',
      className: 'btn btn-subtle',
      text: 'Tin này sai hoặc đã hết hàng?',
      onClick: async () => {
        if (reportBtn.disabled) {
          return;
        }
        reportBtn.disabled = true;
        sheetNotice.hidden = true;
        try {
          const updated = await reportListing(listing.id);
          if (updated && updated.status === 'reported') {
            closeDetailSheet();
            showActionFeedback('Cảm ơn bà con. Tin này tạm ẩn để người quản lý xem lại.', 'green');
            await loadListings();
          } else {
            sheetNotice.className = 'notice-box notice-green';
            sheetNotice.textContent = 'Đã ghi nhận báo cáo của bạn. Cảm ơn bà con đã giúp dữ liệu chính xác.';
            sheetNotice.hidden = false;
          }
        } catch (err) {
          sheetNotice.className = 'notice-box notice-red';
          sheetNotice.textContent = err?.message || 'Không thể gửi báo cáo lúc này.';
          sheetNotice.hidden = false;
        } finally {
          reportBtn.disabled = false;
        }
      }
    });

    if (isCollected) {
      sheetPanel.append(header, detailsBlock, connectActions);
    } else {
      sheetPanel.append(header, detailsBlock, connectActions, collectForm, reportBtn);
    }
    sheetBackdrop.hidden = false;
    closeBtn.focus();
  }

  function requestGpsLocation() {
    if (!globalThis.navigator?.geolocation) {
      gpsStatusEl.textContent = 'Máy này không dò được vị trí. Bà con chọn ấp trong mục “Lọc kỹ hơn” nhé.';
      gpsStatusEl.hidden = false;
      return;
    }
    const currentSeq = ++gpsSeq;
    gpsStatusEl.textContent = 'Đang dò vị trí của bạn…';
    gpsStatusEl.hidden = false;
    globalThis.navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (currentSeq !== gpsSeq) {
          return;
        }
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (!isValidCoordinates(lat, lng)) {
          return;
        }
        originCoords = { lat, lng };
        originSource = 'gps';
        communeSelect.value = '';
        gpsStatusEl.textContent = `Đã định vị tại ${lat.toFixed(4)}, ${lng.toFixed(4)}.`;
        gpsStatusEl.hidden = false;
        if (mapInstance) {
          mapInstance.setView([lat, lng], 13);
        }
        loadListings();
      },
      () => {
        if (currentSeq !== gpsSeq) {
          return;
        }
        gpsStatusEl.textContent = 'Chưa dò được vị trí. Bà con chọn ấp trong mục “Lọc kỹ hơn” nhé.';
        gpsStatusEl.hidden = false;
      },
      { timeout: 8000, enableHighAccuracy: false, maximumAge: 60000 }
    );
  }

  function updateCategoryCounts(sourceItems) {
    const counts = new Map();
    for (const cat of BYPRODUCT_CATEGORIES) {
      counts.set(cat.id, 0);
    }
    for (const item of sourceItems) {
      counts.set(item.category, (counts.get(item.category) || 0) + 1);
    }
    const allSpan = categoryCountSpans.get('all');
    if (allSpan) {
      allSpan.textContent = String(sourceItems.length);
    }
    for (const cat of BYPRODUCT_CATEGORIES) {
      const sp = categoryCountSpans.get(cat.id);
      if (sp) {
        sp.textContent = String(counts.get(cat.id) || 0);
      }
    }
  }

  function applyClientFiltersAndRender() {
    const q = searchQuery.trim().toLowerCase();
    let filtered = rawFetchedListings.filter((item) => {
      if (filters.quickDry && item.moistureState !== 'dry') {
        return false;
      }
      if (filters.quickTruck && item.accessRoad !== 'truck') {
        return false;
      }
      if (q) {
        const catObj = getByproductCategoryById(item.category);
        const haystack = [
          catObj ? catObj.name : '',
          item.locationNote || '',
          item.contactName || '',
          item.priceNote || '',
          item.rawVoiceText || '',
          `#${item.id}`
        ].join(' ').toLowerCase();
        if (!haystack.includes(q)) {
          return false;
        }
      }
      return true;
    });

    if (sortMode === 'newest') {
      filtered.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0) || b.id - a.id);
    } else if (sortMode === 'urgent') {
      filtered.sort((a, b) => (a.expiresAt || 0) - (b.expiresAt || 0));
    } else if (sortMode === 'qty_desc') {
      filtered.sort((a, b) => (Number(b.estimatedKg) || 0) - (Number(a.estimatedKg) || 0));
    } else if (sortMode === 'free_first') {
      filtered.sort((a, b) => {
        if (a.offerType === b.offerType) {
          return (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999);
        }
        return a.offerType === 'free' ? -1 : 1;
      });
    }

    listings = filtered;

    const totalKg = listings.reduce((sum, item) => sum + (Number(item.estimatedKg) || 0), 0);
    const freeCount = listings.filter((item) => item.offerType === 'free').length;
    const co2Tons = (totalKg * 1.46) / 1000;
    const regionName = getRegion().shortName;

    kpiTotalCount.textContent = formatViNumber(listings.length, 0);
    kpiTotalTons.textContent = `~${formatViNumber(totalKg / 1000, 1)} tấn`;
    kpiFreeCount.textContent = `${freeCount} tin 0đ`;
    kpiCo2Saved.textContent = `~${formatViNumber(co2Tons, 1)} tấn`;

    liveSummaryBar.textContent = listings.length > 0
      ? `Trong ${listings.length} tin quanh ${regionName} có ${freeCount} tin cho không.`
      : `Chưa có tin nào khớp bộ lọc quanh ${regionName}.`;

    renderFlashSaleItems();
    renderStateBox();
    if (viewMode !== 'list') {
      renderMapMarkers();
    }
    if (viewMode !== 'map') {
      renderListItems();
    }
  }

  async function loadListings() {
    if (activeAbort) {
      activeAbort.abort();
    }
    const controller = new AbortController();
    activeAbort = controller;

    loading = true;
    errorMessage = '';
    isOfflineError = false;
    renderStateBox();

    const origin = getEffectiveOrigin();
    try {
      const items = await fetchListings(
        {
          category: filters.category,
          offerType: filters.offerType,
          radiusKm: filters.radiusKm,
          lat: origin.lat,
          lng: origin.lng,
          limit: 200
        },
        { signal: controller.signal }
      );
      if (activeAbort !== controller) {
        return;
      }
      rawFetchedListings = sortByDistance(items, origin.lat, origin.lng);
      if (filters.category === 'all') {
        updateCategoryCounts(rawFetchedListings);
      }
      visibleCount = PAGE_SIZE;
      loading = false;
      applyClientFiltersAndRender();
    } catch (err) {
      if (isAbortError(err) || activeAbort !== controller) {
        return;
      }
      loading = false;
      rawFetchedListings = [];
      listings = [];
      liveSummaryBar.textContent = 'Chưa tải được tin mới. Phần Tính giá vẫn dùng được khi không có mạng.';
      isOfflineError = Boolean(err?.isOffline || err?.isNetworkError || !globalThis.navigator?.onLine);
      errorMessage = err?.message || 'Không thể tải danh sách phụ phẩm.';
      renderStateBox();
      renderMapMarkers();
      renderListItems();
    }
  }

  categorySelect.addEventListener('change', () => {
    filters.category = categorySelect.value;
    const allCards = byproductCardsRow.querySelectorAll('.byproduct-3d-card');
    for (const c of allCards) {
      c.classList.toggle('is-active-3d', c.getAttribute('data-category-id') === categorySelect.value);
    }
    syncQuickFilterButtons();
    loadListings();
  });
  offerSelect.addEventListener('change', () => {
    filters.offerType = offerSelect.value;
    syncQuickFilterButtons();
    loadListings();
  });
  radiusSelect.addEventListener('change', () => {
    filters.radiusKm = radiusSelect.value;
    syncQuickFilterButtons();
    loadListings();
  });
  communeSelect.addEventListener('change', () => {
    gpsSeq += 1;
    const region = getRegion();
    const idxStr = communeSelect.value;
    if (idxStr === '') {
      originCoords = null;
      originSource = 'region';
      gpsStatusEl.hidden = true;
    } else {
      const idx = parseStrictInt(idxStr);
      const commune = idx !== null && idx >= 0 ? region.communes[idx] : null;
      if (commune) {
        originCoords = { lat: commune.lat, lng: commune.lng };
        originSource = 'commune';
        gpsStatusEl.textContent = `Đang tính khoảng cách từ ${commune.name}.`;
        gpsStatusEl.hidden = false;
      }
    }
    const target = getEffectiveOrigin();
    if (mapInstance) {
      mapInstance.setView([target.lat, target.lng], getRegion().defaultZoom || 13);
    }
    loadListings();
  });

  syncCommuneOptions();

  return {
    onShow() {
      if (!mounted) {
        mounted = true;
        setViewMode('both');
        loadListings();
      } else if (viewMode !== 'list' && mapInstance) {
        setTimeout(() => mapInstance.invalidateSize(), 50);
      }
    },
    onRegionChanged() {
      gpsSeq += 1;
      originCoords = null;
      originSource = 'region';
      gpsStatusEl.hidden = true;
      syncCommuneOptions();
      const region = getRegion();
      if (mapInstance) {
        mapInstance.setView(region.center, region.defaultZoom);
      }
      if (mounted) {
        loadListings();
      }
    },
    refresh() {
      if (mounted) {
        loadListings();
      }
    },
    applyExternalSearch({ category, offerType, query, scrollToCatalog } = {}) {
      let needReload = false;
      if (typeof category === 'string' && filters.category !== category) {
        filters.category = category;
        categorySelect.value = category;
        const allCards = byproductCardsRow.querySelectorAll('.byproduct-3d-card');
        for (const c of allCards) {
          c.classList.toggle('is-active-3d', c.getAttribute('data-category-id') === category);
        }
        needReload = true;
      }
      if (typeof offerType === 'string' && filters.offerType !== offerType) {
        filters.offerType = offerType;
        offerSelect.value = offerType;
        needReload = true;
      }
      if (typeof query === 'string') {
        searchQuery = query;
        localSearchInput.value = query;
      }
      syncQuickFilterButtons();
      if (needReload) {
        loadListings();
      } else {
        applyClientFiltersAndRender();
      }
      if (scrollToCatalog) {
        const catSection = document.getElementById('mall-all-listings-section');
        if (catSection) {
          catSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    }
  };
}
