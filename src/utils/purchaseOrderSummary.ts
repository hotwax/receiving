type Quantity = number | string | null;

interface PurchaseOrderReceipt {
  orderItemSeqId?: string;
  productId: string;
  quantityAccepted?: Quantity;
}

interface PurchaseOrderItem extends PurchaseOrderReceipt {
  quantity?: Quantity;
  statusId?: string;
}

function nonnegativeQuantity(value?: Quantity) {
  const quantity = Number(value);
  return Number.isFinite(quantity) ? Math.max(quantity, 0) : 0;
}

export function getPurchaseOrderSummary(items: PurchaseOrderItem[], receipts: PurchaseOrderReceipt[]) {
  const acceptedByLine = new Map<string, number>();
  for (const receipt of receipts) {
    // An unlinked receipt records an extra product rather than a receipt against an ordered line.
    if (!receipt.orderItemSeqId) continue;
    const lineKey = `${receipt.orderItemSeqId}:${receipt.productId}`;
    acceptedByLine.set(lineKey, (acceptedByLine.get(lineKey) ?? 0) + nonnegativeQuantity(receipt.quantityAccepted));
  }

  const summary = { ordered: 0, scanned: 0, unscanned: 0, unsaved: 0 };
  for (const item of items) {
    if (!item.orderItemSeqId || item.statusId === 'ITEM_CANCELLED' || item.statusId === 'ITEM_REJECTED') continue;

    const ordered = nonnegativeQuantity(item.quantity);
    const unsaved = nonnegativeQuantity(item.quantityAccepted);
    const scanned = (acceptedByLine.get(`${item.orderItemSeqId}:${item.productId}`) ?? 0) + unsaved;
    summary.ordered += ordered;
    summary.scanned += scanned;
    summary.unsaved += unsaved;
    if (item.statusId !== 'ITEM_COMPLETED') {
      summary.unscanned += Math.max(ordered - scanned, 0);
    }
  }

  return summary;
}
