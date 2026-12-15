export const CLOUD_CONFIG = {
  region: 'ap-southeast-2 (Sydney)',
  apiGateway: 'https://xtcr07t17c.execute-api.ap-southeast-2.amazonaws.com',
  dynamoTable: 'GroBot_PestAlerts',
  s3Bucket: 'grobot-cloud-raw-444',
};

export const PEST_META = {
  RAT: { label: 'Rat', emoji: '🐀', color: '#dc2626', bg: '#fef2f2' },
  COCKROACH: { label: 'Cockroach', emoji: '🪳', color: '#d97706', bg: '#fffbeb' },
  LIZARD: { label: 'Lizard', emoji: '🦎', color: '#0284c7', bg: '#f0f9ff' },
  SNAKE: { label: 'Snake', emoji: '🐍', color: '#7c3aed', bg: '#f5f3ff' },
  CAT: { label: 'Cat', emoji: '🐈', color: '#0f766e', bg: '#f0fdfa' },
  OTHER: { label: 'Other', emoji: '🐾', color: '#475569', bg: '#f1f5f9' },
};

export const CONFIGURED_STORE_AREAS = [
  'Dairy Section',
  'Grocery Section',
  'Storage Room',
  'Back Entrance',
];

export const STORE_MONITORING_UNITS = [
  {
    unitLabel: 'Unit 1',
    id: 'PIR-01',
    area: 'Dairy Section',
    location: 'Dairy Section – Corner',
    formalName: 'Dairy Section Detector',
  },
  {
    unitLabel: 'Unit 2',
    id: 'PIR-02',
    area: 'Grocery Section',
    location: 'Grocery Section – Bottom Shelf',
    formalName: 'Grocery Section Detector',
  },
  {
    unitLabel: 'Unit 3',
    id: 'PIR-03',
    area: 'Storage Room',
    location: 'Storage Room – Rear Corner',
    formalName: 'Storage Room Detector',
  },
  {
    unitLabel: 'Unit 4',
    id: 'PIR-04',
    area: 'Back Entrance',
    location: 'Back Entrance – Drain Area',
    formalName: 'Back Entrance Detector',
  },
  {
    unitLabel: 'Unit 5',
    id: 'CAM-01',
    area: 'Overhead Store Rail',
    location: 'Overhead Store Rail',
    formalName: 'Overhead Camera',
  },
];

export const SHOP_DIRECTORY = [
  { shop_id: 'SHOP-001', name: 'Lakshmi Kirana & General Store', owner: 'Ramesh Nair', area: 'Indiranagar Cluster' },
  { shop_id: 'SHOP-002', name: 'Annapurna Provision Mart', owner: 'Suresh Gupta', area: 'Koramangala Cluster' },
  { shop_id: 'SHOP-003', name: 'Ganesh Super Bazar', owner: 'Mahesh Kulkarni', area: 'Jayanagar Cluster' },
  { shop_id: 'SHOP-004', name: 'Kaveri Mini Mart', owner: 'Deepak Hegde', area: 'Indiranagar Cluster' },
  { shop_id: 'SHOP-005', name: 'Balaji Grain & Grocery', owner: 'Vikram Sharma', area: 'Malleshwaram Cluster' },
  { shop_id: 'SHOP-006', name: 'Shree Sai Daily Needs', owner: 'Prakash Joshi', area: 'Koramangala Cluster' },
  { shop_id: 'SHOP-007', name: 'Narmada Kirana House', owner: 'Anita Deshmukh', area: 'Jayanagar Cluster' },
  { shop_id: 'SHOP-008', name: 'Metro Corner Groceries', owner: 'Arjun Verma', area: 'Malleshwaram Cluster' },
];
