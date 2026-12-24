// Cloudflare Pages Function: mirrors the /api/* endpoints from server.js
// Handles all /api/* routes (catch-all). masterData is in-memory sample data,
// so POST/PUT/DELETE changes are ephemeral per isolate (same as server.js restarts).
import masterData from '../../shared/master-data.js';

function generateInvoiceNumber() {
  const lastInvoice = masterData.invoices.length > 0
    ? masterData.invoices[masterData.invoices.length - 1].invoiceNo
    : 'INV-000';
  return 'INV-' + String(parseInt(lastInvoice.replace('INV-', '')) + 1).padStart(3, '0');
}

function generatePONumber() {
  const lastPO = masterData.purchaseOrders.length > 0
    ? masterData.purchaseOrders[masterData.purchaseOrders.length - 1].poNumber
    : 'PO-000';
  return 'PO-' + String(parseInt(lastPO.replace('PO-', '')) + 1).padStart(3, '0');
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}

export async function onRequest(context) {
  const { request } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      }
    });
  }

  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method;
  const query = Object.fromEntries(url.searchParams.entries());

  if (pathname === '/api/customers' && method === 'GET') return json(masterData.customers);
  if (pathname === '/api/styles' && method === 'GET') return json(masterData.styles);
  if (pathname === '/api/colours' && method === 'GET') {
    let colours = masterData.styleColours;
    if (query.styleId) colours = colours.filter(c => c.styleId === parseInt(query.styleId));
    return json(colours);
  }
  if (pathname === '/api/orders' && method === 'GET') {
    let orders = masterData.orders;
    if (query.customerId) orders = orders.filter(o => o.customerId === parseInt(query.customerId));
    if (query.styleId) orders = orders.filter(o => o.styleId === parseInt(query.styleId));
    if (query.colourCode) orders = orders.filter(o => o.colourCode === query.colourCode);
    return json(orders);
  }
  if (pathname === '/api/invoice-number' && method === 'GET') return json({ invoiceNo: generateInvoiceNumber() });
  if (pathname === '/api/invoices' && method === 'GET') return json(masterData.invoices);
  if (pathname === '/api/invoices' && method === 'POST') {
    try {
      const invoiceData = await request.json();
      invoiceData.id = masterData.invoices.length + 1;
      invoiceData.createdAt = new Date().toISOString();
      masterData.invoices.push(invoiceData);
      return json({ success: true, invoice: invoiceData }, 201);
    } catch (e) {
      return json({ success: false, error: 'Invalid JSON' }, 400);
    }
  }
  if (pathname === '/api/invoices' && method === 'DELETE') {
    masterData.invoices = masterData.invoices.filter(inv => inv.invoiceNo !== query.invoiceNo);
    return json({ success: true });
  }
  if (pathname === '/api/purchase-orders' && method === 'GET') {
    let purchaseOrders = masterData.purchaseOrders;
    if (query.styleId) purchaseOrders = purchaseOrders.filter(po => po.styleId === parseInt(query.styleId));
    if (query.colourCode) purchaseOrders = purchaseOrders.filter(po => po.colourCode === query.colourCode);
    if (query.customerId) purchaseOrders = purchaseOrders.filter(po => po.customerId === parseInt(query.customerId));
    return json(purchaseOrders);
  }
  if (pathname === '/api/purchase-orders' && method === 'POST') {
    try {
      const poData = await request.json();
      poData.id = masterData.purchaseOrders.length + 1;
      poData.poNumber = poData.poNumber || generatePONumber();
      poData.balanceQuantity = poData.quantity;
      poData.status = 'Pending';
      masterData.purchaseOrders.push(poData);
      return json({ success: true, purchaseOrder: poData }, 201);
    } catch (e) {
      return json({ success: false, error: 'Invalid JSON' }, 400);
    }
  }
  if (pathname === '/api/purchase-orders' && method === 'PUT') {
    try {
      const updatedPO = await request.json();
      const index = masterData.purchaseOrders.findIndex(po => po.id === updatedPO.id);
      if (index === -1) return json({ success: false, error: 'PO not found' }, 404);
      masterData.purchaseOrders[index] = updatedPO;
      return json({ success: true, purchaseOrder: updatedPO });
    } catch (e) {
      return json({ success: false, error: 'Invalid JSON' }, 400);
    }
  }
  if (pathname === '/api/purchase-orders' && method === 'DELETE') {
    masterData.purchaseOrders = masterData.purchaseOrders.filter(po => po.id !== parseInt(query.id));
    return json({ success: true });
  }

  return json({ error: 'Endpoint not found' }, 404);
}
