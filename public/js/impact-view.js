import { fetchImpact, isAbortError } from './api.js';
import {
  createEl,
  formatViNumber,
  getBrowserStorage,
  getPendingCalcCount
} from './state.js';

export function createImpactView({
  container,
  onNavigatePost,
  onNavigateCalc
}) {
  const storage = getBrowserStorage();
  let metrics = null;
  let loading = false;
  let errorMessage = '';
  let isOffline = false;
  let activeAbort = null;
  let mounted = false;

  const headerBlock = createEl('div', { className: 'screen-header' },
    createEl('h1', { id: 'heading-impact', className: 'screen-title', text: 'Cả xã đã làm được gì' }),
    createEl('p', {
      className: 'screen-lead',
      text: 'Mỗi lần có người đến lấy rơm, lấy bắp thay vì đem đốt, con số dưới đây tăng thêm một chút.'
    })
  );

  const stateNotice = createEl('div', { attrs: { hidden: true } });
  const focalBlock = createEl('div', { className: 'surface-block notice-green' });
  const statsList = createEl('div', { className: 'divider-list' });
  const formulaDetails = createEl('details', { className: 'details-block' },
    createEl('summary', { text: 'Những con số này tính ra sao?' }),
    createEl('div', { className: 'field-group' },
      createEl('p', {
        className: 'listing-note',
        text: 'Hệ số ước tính: 1 kg phụ phẩm được thu gom tái sử dụng (làm nấm, thức ăn gia súc, ủ phân) giúp tránh phát thải khoảng 1,46 kg CO₂ tương đương so với đốt bỏ ngoài đồng (tham chiếu hệ số phát thải đốt rơm rạ của IPCC/FAO).'
      }),
      createEl('p', {
        className: 'field-hint',
        text: 'Khối lượng cứu được ưu tiên tính theo số kg thu gom thực tế đã xác nhận, nếu chưa nhập sẽ lấy theo khối lượng ước tính quy đổi.'
      })
    )
  );

  const refreshBtn = createEl('button', {
    type: 'button',
    className: 'btn btn-primary',
    text: 'Làm mới số liệu',
    onClick: () => loadImpact()
  });

  container.append(
    headerBlock,
    stateNotice,
    focalBlock,
    statsList,
    formulaDetails,
    refreshBtn
  );

  function renderBody() {
    refreshBtn.disabled = loading;

    if (loading && !metrics) {
      stateNotice.className = 'surface-block';
      stateNotice.replaceChildren(createEl('p', { className: 'field-hint', text: 'Đang tải số liệu…' }));
      stateNotice.hidden = false;
      focalBlock.hidden = true;
      statsList.hidden = true;
      return;
    }

    if (errorMessage) {
      stateNotice.className = 'surface-block';
      stateNotice.replaceChildren(
        createEl('div', { className: 'notice-box notice-red', text: errorMessage }),
        createEl('div', { className: 'row-inline' },
          createEl('button', {
            type: 'button',
            className: 'btn btn-inline-primary',
            text: 'Thử lại',
            onClick: () => loadImpact()
          }),
          isOffline || !globalThis.navigator?.onLine
            ? createEl('button', {
              type: 'button',
              className: 'btn btn-secondary',
              text: 'Mở Công cụ tính giá',
              onClick: () => onNavigateCalc()
            })
            : null
        )
      );
      stateNotice.hidden = false;
      focalBlock.hidden = !metrics;
      statsList.hidden = !metrics;
      if (!metrics) {
        return;
      }
    } else {
      stateNotice.hidden = true;
    }

    if (!metrics) {
      return;
    }

    const pending = getPendingCalcCount(storage);
    const isEmpty =
      metrics.totalListings === 0 &&
      metrics.collectedListings === 0 &&
      metrics.totalPriceCalculations === 0 &&
      pending === 0;

    if (isEmpty) {
      stateNotice.className = 'surface-block';
      stateNotice.replaceChildren(
        createEl('p', {
          text: 'Chưa có số liệu nào. Đăng tin phụ phẩm đầu tiên để bắt đầu ghi nhận nhé.'
        }),
        createEl('div', { className: 'row-inline' },
          createEl('button', {
            type: 'button',
            className: 'btn btn-inline-primary',
            text: 'Đăng tin phụ phẩm',
            onClick: () => onNavigatePost()
          })
        )
      );
      stateNotice.hidden = false;
    }

    focalBlock.hidden = false;
    statsList.hidden = false;

    const equivSao = Math.max(0, Math.round((Number(metrics.totalKgDiverted) || 0) / 556));
    const equivTrees = Math.max(0, Math.round((Number(metrics.estimatedCo2SavedKg) || 0) / 22));
    const bentoGrid = createEl('div', { className: 'eco-bento-grid' },
      createEl('div', { className: 'eco-bento-card' },
        createEl('span', { className: 'eco-bento-val', text: `~${formatViNumber(equivSao, 0)} sào` }),
        createEl('span', { className: 'eco-bento-lbl', text: 'ruộng rẫy không phải đốt đồng' })
      ),
      createEl('div', { className: 'eco-bento-card' },
        createEl('span', { className: 'eco-bento-val', text: `~${formatViNumber(equivTrees, 0)} cây` }),
        createEl('span', { className: 'eco-bento-lbl', text: 'cây xanh lớn phải hút CO₂ cả năm mới bằng' })
      )
    );
    focalBlock.replaceChildren(
      createEl('p', { className: 'field-label', text: 'Phụ phẩm đã được lấy đi thay vì đem đốt' }),
      createEl('p', { className: 'focal-number', text: `${formatViNumber(metrics.totalKgDiverted, 1)} kg` }),
      createEl('p', { className: 'field-label', text: 'Lượng CO₂ ước tính không bị thải ra' }),
      createEl('p', { className: 'focal-number', text: `${formatViNumber(metrics.estimatedCo2SavedKg, 2)} kg CO₂` }),
      bentoGrid,
      createEl('p', {
        className: 'listing-note',
        text: `Số liệu trên tính theo ${formatViNumber(metrics.collectedListings, 0)} lô đã xác nhận thu gom thực tế (hiện còn ${formatViNumber(metrics.activeListings, 0)} tin đang chờ người đến lấy), tương đương dọn sạch ~${formatViNumber(equivSao, 0)} sào ruộng rẫy và lượng CO₂ hấp thụ của ~${formatViNumber(equivTrees, 0)} cây xanh trong 1 năm.`
      })
    );

    statsList.replaceChildren(
      createEl('div', { className: 'stat-row' },
        createEl('span', { text: 'Tổng số tin đã đăng' }),
        createEl('span', { className: 'stat-value', text: formatViNumber(metrics.totalListings, 0) })
      ),
      createEl('div', { className: 'stat-row' },
        createEl('span', { text: 'Tin đang chờ người lấy' }),
        createEl('span', { className: 'stat-value', text: formatViNumber(metrics.activeListings, 0) })
      ),
      createEl('div', { className: 'stat-row' },
        createEl('span', { text: 'Lần đã lấy xong' }),
        createEl('span', { className: 'stat-value', text: formatViNumber(metrics.collectedListings, 0) })
      ),
      createEl('div', { className: 'stat-row' },
        createEl('span', { text: 'Lượt dùng máy tính giá' }),
        createEl('span', { className: 'stat-value', text: formatViNumber(metrics.totalPriceCalculations, 0) })
      )
    );
  }

  async function loadImpact() {
    if (activeAbort) {
      activeAbort.abort();
    }
    const controller = new AbortController();
    activeAbort = controller;
    loading = true;
    errorMessage = '';
    isOffline = false;
    renderBody();

    try {
      const data = await fetchImpact({ signal: controller.signal });
      if (activeAbort !== controller) {
        return;
      }
      metrics = data;
      loading = false;
      renderBody();
    } catch (err) {
      if (isAbortError(err) || activeAbort !== controller) {
        return;
      }
      loading = false;
      isOffline = Boolean(err?.isOffline || err?.isNetworkError || !globalThis.navigator?.onLine);
      errorMessage = err?.message || 'Không thể tải số liệu tác động.';
      renderBody();
    }
  }

  return {
    onShow() {
      mounted = true;
      loadImpact();
    },
    refresh() {
      if (mounted) {
        loadImpact();
      }
    }
  };
}
