const masterData = {
  customers: [
    {
      id: 1,
      name: 'ABC Textiles Ltd.',
      code: 'CUST001',
      address: '123 Industrial Area, Textile Zone',
      city: 'Mumbai',
      state: 'Maharashtra',
      stateCode: '27',
      country: 'India',
      phone: '+91-9876543210',
      email: 'info@abctextiles.com',
      gstin: '27AAAPL1234C1ZV',
      bankName: 'State Bank of India',
      accountNo: '123456789012',
      ifscCode: 'SBIN0001234',
      branchName: 'Mumbai Main Branch',
      paymentTerms: '30 days from invoice date',
      deliveryTerms: 'Ex-Works Mumbai',
      defaultDeclaration: 'We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.'
    },
    {
      id: 2,
      name: 'XYZ Garments Pvt Ltd.',
      code: 'CUST002',
      address: '456 Export Zone, Special Economic Zone',
      city: 'New Delhi',
      state: 'Delhi',
      stateCode: '07',
      country: 'India',
      phone: '+91-8765432109',
      email: 'sales@xyzgarments.com',
      gstin: '07BBBCB1234C1ZV',
      bankName: 'HDFC Bank',
      accountNo: '987654321098',
      ifscCode: 'HDFC0005678',
      branchName: 'Delhi Export Branch',
      paymentTerms: '45 days from invoice date',
      deliveryTerms: 'Ex-Works New Delhi',
      defaultDeclaration: 'We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.'
    },
    {
      id: 3,
      name: 'Global Fashion Inc.',
      code: 'CUST003',
      address: '789 Fashion District, International Zone',
      city: 'Dubai',
      state: 'Dubai',
      country: 'United Arab Emirates',
      phone: '+971-501234567',
      email: 'global@fashion.com',
      gstin: '',
      bankName: 'Emirates NBD',
      accountNo: '555444333222',
      ifscCode: 'EBILAEAD',
      branchName: 'Dubai Main Branch',
      paymentTerms: '60 days from invoice date',
      deliveryTerms: 'FOB Dubai Port',
      defaultDeclaration: 'We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.'
    }
  ],
  styles: [
    {
      id: 1,
      code: 'STY001',
      name: 'Men\'s Cotton Shirt',
      description: 'Classic fit cotton shirt for men',
      hsCode: '62052000',
      baseRate: 250.00,
      category: 'Apparel'
    },
    {
      id: 2,
      code: 'STY002',
      name: 'Women\'s Silk Blouse',
      description: 'Elegant silk blouse with embroidery',
      hsCode: '62063000',
      baseRate: 450.00,
      category: 'Apparel'
    },
    {
      id: 3,
      code: 'STY003',
      name: 'Denim Jeans',
      description: 'Classic blue denim jeans',
      hsCode: '62034200',
      baseRate: 180.00,
      category: 'Apparel'
    },
    {
      id: 4,
      code: 'STY004',
      name: 'Kids T-Shirt',
      description: 'Comfortable cotton t-shirt for kids',
      hsCode: '61091000',
      baseRate: 120.00,
      category: 'Apparel'
    }
  ],
  styleColours: [
    {
      styleId: 1,
      colourCode: 'CLR001',
      colourName: 'White',
      hexCode: '#FFFFFF',
      availableQuantity: 500
    },
    {
      styleId: 1,
      colourCode: 'CLR002',
      colourName: 'Black',
      hexCode: '#000000',
      availableQuantity: 750
    },
    {
      styleId: 1,
      colourCode: 'CLR003',
      colourName: 'Navy Blue',
      hexCode: '#000080',
      availableQuantity: 300
    },
    {
      styleId: 2,
      colourCode: 'CLR004',
      colourName: 'Pink',
      hexCode: '#FFC0CB',
      availableQuantity: 400
    },
    {
      styleId: 2,
      colourCode: 'CLR005',
      colourName: 'Beige',
      hexCode: '#F5F5DC',
      availableQuantity: 250
    },
    {
      styleId: 2,
      colourCode: 'CLR006',
      colourName: 'Cream',
      hexCode: '#FFFDD0',
      availableQuantity: 350
    },
    {
      styleId: 3,
      colourCode: 'CLR007',
      colourName: 'Light Blue',
      hexCode: '#ADD8E6',
      availableQuantity: 600
    },
    {
      styleId: 3,
      colourCode: 'CLR008',
      colourName: 'Dark Blue',
      hexCode: '#00008B',
      availableQuantity: 450
    },
    {
      styleId: 4,
      colourCode: 'CLR009',
      colourName: 'Red',
      hexCode: '#FF0000',
      availableQuantity: 800
    },
    {
      styleId: 4,
      colourCode: 'CLR010',
      colourName: 'Green',
      hexCode: '#008000',
      availableQuantity: 650
    }
  ],
  orders: [
    {
      id: 1,
      orderId: 'ORD001',
      customerId: 1,
      styleId: 1,
      colourCode: 'CLR001',
      quantity: 100,
      rate: 250.00,
      balanceQuantity: 100
    },
    {
      id: 2,
      orderId: 'ORD002',
      customerId: 1,
      styleId: 1,
      colourCode: 'CLR002',
      quantity: 150,
      rate: 250.00,
      balanceQuantity: 150
    },
    {
      id: 3,
      orderId: 'ORD003',
      customerId: 2,
      styleId: 2,
      colourCode: 'CLR004',
      quantity: 75,
      rate: 450.00,
      balanceQuantity: 75
    }
  ],
  purchaseOrders: [
    {
      id: 1,
      poNumber: 'PO-001',
      customerId: 1,
      styleId: 1,
      colourCode: 'CLR001',
      quantity: 100,
      rate: 250.00,
      balanceQuantity: 100,
      orderDate: '2024-01-15',
      deliveryDate: '2024-03-15',
      status: 'Pending'
    },
    {
      id: 2,
      poNumber: 'PO-002',
      customerId: 1,
      styleId: 1,
      colourCode: 'CLR002',
      quantity: 150,
      rate: 250.00,
      balanceQuantity: 150,
      orderDate: '2024-01-20',
      deliveryDate: '2024-03-20',
      status: 'Pending'
    },
    {
      id: 3,
      poNumber: 'PO-003',
      customerId: 2,
      styleId: 2,
      colourCode: 'CLR004',
      quantity: 75,
      rate: 450.00,
      balanceQuantity: 75,
      orderDate: '2024-02-01',
      deliveryDate: '2024-04-01',
      status: 'Pending'
    },
    {
      id: 4,
      poNumber: 'PO-004',
      customerId: 1,
      styleId: 1,
      colourCode: 'CLR003',
      quantity: 200,
      rate: 250.00,
      balanceQuantity: 200,
      orderDate: '2024-02-10',
      deliveryDate: '2024-04-10',
      status: 'Pending'
    }
  ],
  invoices: []
};


module.exports = masterData;
