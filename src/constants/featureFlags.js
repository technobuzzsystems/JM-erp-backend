const FEATURE_FLAG_DEFAULTS = [
  { key: 'INQUIRY', name: 'Inquiry', category: 'Core Workflow', description: 'Customer inquiries and drawing intake', is_enabled: true },
  { key: 'QUOTATION', name: 'Quotation', category: 'Core Workflow', description: 'Quotation creation and approval', is_enabled: true },
  { key: 'JOB_CARD', name: 'Job Card', category: 'Core Workflow', description: 'Job card creation and tracking', is_enabled: true },
  { key: 'CUTTING_WORKFLOW', name: 'Cutting Workflow', category: 'Core Workflow', description: 'Cutting production stage', is_enabled: true },
  { key: 'CUTTING_QC', name: 'Cutting QC', category: 'Core Workflow', description: 'Cutting quality inspection', is_enabled: true },
  { key: 'BENDING_WORKFLOW', name: 'Bending Workflow', category: 'Core Workflow', description: 'Bending production stage', is_enabled: true },
  { key: 'BENDING_QC', name: 'Bending QC', category: 'Core Workflow', description: 'Bending quality inspection', is_enabled: true },
  { key: 'CHARGES_WORKFLOW', name: 'Charges Workflow', category: 'Core Workflow', description: 'Job charges and cost calculation', is_enabled: true },
  { key: 'DISPATCH_WORKFLOW', name: 'Dispatch Workflow', category: 'Core Workflow', description: 'Dispatch assignment and completion', is_enabled: true },
  { key: 'INVOICING_WORKFLOW', name: 'Invoicing Workflow', category: 'Core Workflow', description: 'Invoices, challans, and payments', is_enabled: true },

  { key: 'SHEET_INVENTORY', name: 'Sheet Inventory', category: 'Inventory & Purchase', description: 'Company sheet stock', is_enabled: true },
  { key: 'CUSTOMER_INVENTORY', name: 'Customer Inventory', category: 'Inventory & Purchase', description: 'Customer-owned sheet stock', is_enabled: true },
  { key: 'SCRAP_INVENTORY', name: 'Scrap Inventory', category: 'Inventory & Purchase', description: 'Scrap stock tracking', is_enabled: true },
  { key: 'PURCHASE_ORDERS', name: 'Purchase Orders', category: 'Inventory & Purchase', description: 'Purchase order management', is_enabled: true },
  { key: 'VENDORS', name: 'Vendors', category: 'Inventory & Purchase', description: 'Vendor master', is_enabled: true },

  { key: 'OTP_LOGIN', name: 'OTP Login', category: 'Client-Specific Features', description: 'Mobile OTP login for admin accounts', is_enabled: true },
  { key: 'CUSTOMER_MATERIAL_RATES', name: 'Customer Material Rates', category: 'Client-Specific Features', description: 'Per-customer material and cutting rates', is_enabled: true },
  { key: 'QUOTATION_DISCOUNT', name: 'Quotation Discount', category: 'Client-Specific Features', description: 'Discount fields on quotations', is_enabled: true },
  { key: 'CUTTING_REPETITIONS', name: 'Cutting Repetitions', category: 'Client-Specific Features', description: 'Cutting repetition cycles on job cards', is_enabled: true },
  { key: 'HIDE_CUSTOMER_NAMES', name: 'Hide Customer Names', category: 'Client-Specific Features', description: 'Option to hide customer names from operators', is_enabled: true },
  { key: 'PRODUCTION_REPORT_OCR', name: 'Production Report OCR', category: 'Client-Specific Features', description: 'Upload and parse machine production reports', is_enabled: true },
  { key: 'EMAIL_NOTIFICATIONS', name: 'Email Notifications', category: 'Client-Specific Features', description: 'Outbound email notifications', is_enabled: true },

  { key: 'WHATSAPP_NOTIFICATIONS', name: 'WhatsApp Notifications', category: 'Optional Integrations', description: 'WhatsApp notification integration', is_enabled: false },
  { key: 'AI_CHATBOT', name: 'AI Chatbot', category: 'Optional Integrations', description: 'In-app AI assistant', is_enabled: false },
  { key: 'LST_WORKFLOW', name: 'LST Workflow', category: 'Optional Integrations', description: 'LST production workflow', is_enabled: false },
];

module.exports = {
  FEATURE_FLAG_DEFAULTS,
};
