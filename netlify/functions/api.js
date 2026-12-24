// Netlify Function: mirrors the /api/* endpoints from server.js
// Note: masterData is in-memory sample data (same as local server.js),
// so POST/PUT/DELETE changes are ephemeral per function instance.
const masterData = require('../../shared/master-data');

function generateInvoiceNumber() {
  const lastInvoice = masterData.invoices.length > 0
    ? masterData.invoices[masterData.invoices.length - 1].invoiceNo
    : 'INV-000';
  const number = parseInt(lastInvoice.replace('INV-', '')) + 1;
  return 'INV-' + String(number).padStart(3, '0');
}

function generatePONumber() {
  const lastPO = masterData.purchaseOrders.length > 0
    ? masterData.purchaseOrders[masterData.purchaseOrders.length - 1].poNumber
    : 'PO-000';
  const number = parseInt(lastPO.replace('PO-', '')) + 1;
  return 'PO-' + String(number).padStart(3, '0');
}

function json(statusCode, data) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    },
    body: JSON.stringify(data)
  };
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }, body: '' };
  }

  const pathname = event.path || '';
  const method = event.httpMethod;
  const query = event.queryStringParameters || {};

  if (pathname === '/api/customers' && method === 'GET') {
    return json(200, masterData.customers);
  }
  if (pathname === '/api/styles' && method === 'GET') {
    return json(200, masterData.styles);
  }
  if (pathname === '/api/colours' && method === 'GET') {
    let colours = masterData.styleColours;
    if (query.styleId) colours = colours.filter(c => c.styleId === parseInt(query.styleId));
    return json(200, colours);
  }
  if (pathname === '/api/orders' && method === 'GET') {
    let orders = masterData.orders;
    if (query.customerId) orders = orders.filter(o => o.customerId === parseInt(query.customerId));
    if (query.styleId) orders = orders.filter(o => o.styleId === parseInt(query.styleId));
    if (query.colourCode) orders = orders.filter(o => o.colourCode === query.colourCode);
    return json(200, orders);
  }
  if (pathname === '/api/invoice-number' && method === 'GET') {
    return json(200, { invoiceNo: generateInvoiceNumber() });
  }
  if (pathname === '/api/invoices' && method === 'GET') {
    return json(200, masterData.invoices);
  }
  if (pathname === '/api/invoices' && method === 'POST') {
    try {
      const invoiceData = JSON.parse(event.body || '{}');
      invoiceData.id = masterData.invoices.length + 1;
      invoiceData.createdAt = new Date().toISOString();
      masterData.invoices.push(invoiceData);
      return json(201, { success: true, invoice: invoiceData });
    } catch (e) {
      return json(400, { success: false, error: 'Invalid JSON' });
    }
  }
  if (pathname === '/api/invoices' && method === 'DELETE') {
    masterData.invoices = masterData.invoices.filter(inv => inv.invoiceNo !== query.invoiceNo);
    return json(200, { success: true });
  }
  if (pathname === '/api/purchase-orders' && method === 'GET') {
    let purchaseOrders = masterData.purchaseOrders;
    if (query.styleId) purchaseOrders = purchaseOrders.filter(po => po.styleId === parseInt(query.styleId));
    if (query.colourCode) purchaseOrders = purchaseOrders.filter(po => po.colourCode === query.colourCode);
    if (query.customerId) purchaseOrders = purchaseOrders.filter(po => po.customerId === parseInt(query.customerId));
    return json(200, purchaseOrders);
  }
  if (pathname === '/api/purchase-orders' && method === 'POST') {
    try {
      const poData = JSON.parse(event.body || '{}');
      poData.id = masterData.purchaseOrders.length + 1;
      poData.poNumber = poData.poNumber || generatePONumber();
      poData.balanceQuantity = poData.quantity;
      poData.status = 'Pending';
      masterData.purchaseOrders.push(poData);
      return json(201, { success: true, purchaseOrder: poData });
    } catch (e) {
      return json(400, { success: false, error: 'Invalid JSON' });
    }
  }
  if (pathname === '/api/purchase-orders' && method === 'PUT') {
    try {
      const updatedPO = JSON.parse(event.body || '{}');
      const index = masterData.purchaseOrders.findIndex(po => po.id === updatedPO.id);
      if (index === -1) return json(404, { success: false, error: 'PO not found' });
      masterData.purchaseOrders[index] = updatedPO;
      return json(200, { success: true, purchaseOrder: updatedPO });
    } catch (e) {
      return json(400, { success: false, error: 'Invalid JSON' });
    }
  }
  if (pathname === '/api/purchase-orders' && method === 'DELETE') {
    masterData.purchaseOrders = masterData.purchaseOrders.filter(po => po.id !== parseInt(query.id));
    return json(200, { success: true });
  }

  return json(404, { error: 'Endpoint not found' });
};
