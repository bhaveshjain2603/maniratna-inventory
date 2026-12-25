export const exactFactoryTag = (value) => new RegExp(`^${String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
export const numberedInventoryIds = (value) => new RegExp(`${exactFactoryTag(value).source.slice(0, -1)}-[0-9]+$`, 'i');
