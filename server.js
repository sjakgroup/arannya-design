const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const crypto = require('crypto');
const zlib = require('zlib');

const PORT = Number(process.env.PORT || 3002);

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ico': 'image/x-icon'
};

let dashboardCachePromise;
const compressedResponseCache = new Map();

function invalidateDashboardCache() {
  dashboardCachePromise = undefined;
}

fs.watch(path.join(__dirname, 'screens'), invalidateDashboardCache);
fs.watch(__dirname, (eventType, filename) => {
  if (filename && filename.toString() === 'dashboard.html') invalidateDashboardCache();
});

function sendStaticResponse(req, res, contentType, body) {
  const content = Buffer.isBuffer(body) ? body : Buffer.from(body);
  const etag = `"${crypto.createHash('sha1').update(content).digest('hex')}"`;
  const headers = {
    'Content-Type': contentType,
    'Cache-Control': 'no-cache',
    ETag: etag,
    Vary: 'Accept-Encoding'
  };
  const validators = (req.headers['if-none-match'] || '').split(',').map(value => value.trim());

  if ((req.method === 'GET' || req.method === 'HEAD') && (validators.includes(etag) || validators.includes('*'))) {
    res.writeHead(304, headers);
    res.end();
    return;
  }

  const acceptsGzip = /(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers['accept-encoding'] || '');
  const compressible = /^(text\/|application\/(?:javascript|json|xml))|image\/svg\+xml/i.test(contentType);
  if (!acceptsGzip || !compressible || content.length < 512) {
    headers['Content-Length'] = content.length;
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : content);
    return;
  }

  let compressed = compressedResponseCache.get(etag);
  if (!compressed) {
    compressed = new Promise((resolve, reject) => {
      zlib.gzip(content, (error, result) => error ? reject(error) : resolve(result));
    });
    compressedResponseCache.set(etag, compressed);
    if (compressedResponseCache.size > 32) {
      compressedResponseCache.delete(compressedResponseCache.keys().next().value);
    }
  }

  compressed.then(result => {
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = result.length;
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : result);
  }).catch(error => {
    compressedResponseCache.delete(etag);
    console.error('Failed to compress response:', error);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Failed to prepare response');
    }
  });
}

const masterData = require('./shared/master-data');

// Generate next invoice number
function generateInvoiceNumber() {
  const lastInvoice = masterData.invoices.length > 0 
    ? masterData.invoices[masterData.invoices.length - 1].invoiceNo 
    : 'INV-000';
  
  const number = parseInt(lastInvoice.replace('INV-', '')) + 1;
  return 'INV-' + String(number).padStart(3, '0');
}

// Generate next PO number
function generatePONumber() {
  const lastPO = masterData.purchaseOrders.length > 0 
    ? masterData.purchaseOrders[masterData.purchaseOrders.length - 1].poNumber 
    : 'PO-000';
  
  const number = parseInt(lastPO.replace('PO-', '')) + 1;
  return 'PO-' + String(number).padStart(3, '0');
}

const server = http.createServer((req, res) => {
  console.log(`${req.method} ${req.url}`);

  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  // API Endpoints
  if (pathname.startsWith('/api/')) {
    handleAPIRequest(req, res, parsedUrl);
    return;
  }

  let requestPath = pathname;
  if (requestPath === '/') {
    requestPath = '/dashboard.html';
  }

  let filePath = path.join(__dirname, requestPath);

  if (!fs.existsSync(filePath)) {
    filePath = path.join(__dirname, 'ERO', requestPath);
  }

  if (!fs.existsSync(filePath) && requestPath.startsWith('/')) {
    filePath = path.join(__dirname, 'ERO', requestPath.substring(1));
  }

  const extname = String(path.extname(filePath)).toLowerCase();
  const contentType = mimeTypes[extname] || 'application/octet-stream';
  const isDashboard = requestPath === '/dashboard.html' && filePath === path.join(__dirname, 'dashboard.html');

  if (isDashboard && dashboardCachePromise) {
    composeDashboard().then(content => sendStaticResponse(req, res, contentType, content)).catch(composeError => {
      console.error('Failed to compose dashboard:', composeError);
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Failed to load dashboard screens', 'utf-8');
    });
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      if (error.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/html' });
        res.end('<h1>404 Not Found</h1>', 'utf-8');
      } else {
        res.writeHead(500);
        res.end(`Server Error: ${error.code}`, 'utf-8');
      }
    } else {
      if (isDashboard) {
        composeDashboard(content).then(renderedDashboard => sendStaticResponse(req, res, contentType, renderedDashboard)).catch(composeError => {
          console.error('Failed to compose dashboard:', composeError);
          res.writeHead(500, { 'Content-Type': 'text/plain' });
          res.end('Failed to load dashboard screens', 'utf-8');
        });
        return;
      }

      sendStaticResponse(req, res, contentType, content);
    }
  });
});

function composeDashboard(content) {
  if (dashboardCachePromise) return dashboardCachePromise;

  const dashboard = content.toString('utf-8');
  const markers = [...dashboard.matchAll(/<!-- SCREEN: ([a-z0-9-]+) -->/g)];
  dashboardCachePromise = Promise.all(markers.map(([, screenName]) =>
    fs.promises.readFile(path.join(__dirname, 'screens', `${screenName}.html`), 'utf-8')
  )).then(screens => {
    let screenIndex = 0;
    return Buffer.from(dashboard.replace(/<!-- SCREEN: [a-z0-9-]+ -->/g, () => screens[screenIndex++]));
  }).catch(error => {
    invalidateDashboardCache();
    throw error;
  });
  return dashboardCachePromise;
}

function handleAPIRequest(req, res, parsedUrl) {
  const pathname = parsedUrl.pathname;
  const method = req.method;

  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // Handle different API endpoints
  if (pathname === '/api/customers' && method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(masterData.customers));
  } else if (pathname === '/api/styles' && method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(masterData.styles));
  } else if (pathname === '/api/colours' && method === 'GET') {
    const styleId = parsedUrl.query.styleId;
    let colours = masterData.styleColours;
    if (styleId) {
      colours = colours.filter(c => c.styleId === parseInt(styleId));
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(colours));
  } else if (pathname === '/api/orders' && method === 'GET') {
    const customerId = parsedUrl.query.customerId;
    const styleId = parsedUrl.query.styleId;
    const colourCode = parsedUrl.query.colourCode;
    
    let orders = masterData.orders;
    if (customerId) {
      orders = orders.filter(o => o.customerId === parseInt(customerId));
    }
    if (styleId) {
      orders = orders.filter(o => o.styleId === parseInt(styleId));
    }
    if (colourCode) {
      orders = orders.filter(o => o.colourCode === colourCode);
    }
    
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(orders));
  } else if (pathname === '/api/invoice-number' && method === 'GET') {
    const invoiceNo = generateInvoiceNumber();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ invoiceNo }));
  } else if (pathname === '/api/invoices' && method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(masterData.invoices));
  } else if (pathname === '/api/invoices' && method === 'POST') {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });
    req.on('end', () => {
      try {
        const invoiceData = JSON.parse(body);
        invoiceData.id = masterData.invoices.length + 1;
        invoiceData.createdAt = new Date().toISOString();
        masterData.invoices.push(invoiceData);
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, invoice: invoiceData }));
      } catch (error) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Invalid JSON' }));
      }
    });
  } else if (pathname === '/api/invoices' && method === 'DELETE') {
    const invoiceNo = parsedUrl.query.invoiceNo;
    masterData.invoices = masterData.invoices.filter(inv => inv.invoiceNo !== invoiceNo);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true }));
  } else if (pathname === '/api/purchase-orders' && method === 'GET') {
    const styleId = parsedUrl.query.styleId;
    const colourCode = parsedUrl.query.colourCode;
    const customerId = parsedUrl.query.customerId;
    
    let purchaseOrders = masterData.purchaseOrders;
    if (styleId) {
      purchaseOrders = purchaseOrders.filter(po => po.styleId === parseInt(styleId));
    }
    if (colourCode) {
      purchaseOrders = purchaseOrders.filter(po => po.colourCode === colourCode);
    }
    if (customerId) {
      purchaseOrders = purchaseOrders.filter(po => po.customerId === parseInt(customerId));
    }
    
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(purchaseOrders));
  } else if (pathname === '/api/purchase-orders' && method === 'POST') {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });
    req.on('end', () => {
      try {
        const poData = JSON.parse(body);
        poData.id = masterData.purchaseOrders.length + 1;
        poData.poNumber = poData.poNumber || generatePONumber();
        poData.balanceQuantity = poData.quantity;
        poData.status = 'Pending';
        masterData.purchaseOrders.push(poData);
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, purchaseOrder: poData }));
      } catch (error) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Invalid JSON' }));
      }
    });
  } else if (pathname === '/api/purchase-orders' && method === 'PUT') {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });
    req.on('end', () => {
      try {
        const updatedPO = JSON.parse(body);
        const index = masterData.purchaseOrders.findIndex(po => po.id === updatedPO.id);
        if (index !== -1) {
          masterData.purchaseOrders[index] = updatedPO;
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, purchaseOrder: updatedPO }));
        } else {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'PO not found' }));
        }
      } catch (error) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Invalid JSON' }));
      }
    });
  } else if (pathname === '/api/purchase-orders' && method === 'DELETE') {
    const poId = parsedUrl.query.id;
    masterData.purchaseOrders = masterData.purchaseOrders.filter(po => po.id !== parseInt(poId));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true }));
  } else {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Endpoint not found' }));
  }
}

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}/`);
  console.log(`Serving from: ${__dirname}`);
  console.log(`Open http://localhost:${PORT}/dashboard.html`);
});
