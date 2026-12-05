export const DEFAULT_REGION_ID = 'xuan_duong';

const RAW_REGIONS = [
  {
    id: 'xuan_duong',
    name: 'Xã Xuân Đường & lân cận (Đồng Nai)',
    shortName: 'Xã Xuân Đường (Đồng Nai)',
    center: [10.7482, 107.1825],
    defaultZoom: 13,
    defaultUnit: 'sao',
    areaLabel: 'sào (1.000 m²)',
    communes: [
      { name: 'Xã Xuân Đường (Phân hiệu 2 THCS Cẩm Đường)', lat: 10.7482, lng: 107.1825 },
      { name: 'Ấp 1, Xã Xuân Đường (Gần chợ Xuân Đường)', lat: 10.7485, lng: 107.1820 },
      { name: 'Ấp 2, Xã Xuân Đường (Đường đan vào ruộng)', lat: 10.7445, lng: 107.1910 },
      { name: 'Ấp 3, Xã Xuân Đường (Sau trường tiểu học)', lat: 10.7550, lng: 107.1845 },
      { name: 'Ấp 4, Xã Xuân Đường (Đường tỉnh 765)', lat: 10.7380, lng: 107.1725 },
      { name: 'Ấp Suối Sóc, Xã Xuân Đường', lat: 10.7525, lng: 107.1750 },
      { name: 'Ấp Cẩm Đường, Xã Xuân Đường', lat: 10.7310, lng: 107.1450 },
      { name: 'Ấp Thừa Đức, Xã Xuân Đường', lat: 10.7680, lng: 107.1710 },
      { name: 'Xã Cẩm Mỹ (giáp ranh)', lat: 10.7850, lng: 107.2350 },
      { name: 'Xã Xuân Phú (giáp ranh)', lat: 10.8150, lng: 107.3050 }
    ]
  }
];

function freezeRegion(region) {
  return Object.freeze({
    ...region,
    center: Object.freeze([...region.center]),
    communes: Object.freeze(region.communes.map((commune) => Object.freeze({ ...commune })))
  });
}

export const REGIONS = Object.freeze(RAW_REGIONS.map(freezeRegion));

const REGION_BY_ID = new Map(REGIONS.map((region) => [region.id, region]));

export function isValidRegionId(regionId) {
  return typeof regionId === 'string' && REGION_BY_ID.has(regionId);
}

export function getRegionById(regionId) {
  if (typeof regionId === 'string' && REGION_BY_ID.has(regionId)) {
    return REGION_BY_ID.get(regionId);
  }
  return REGIONS[0];
}
