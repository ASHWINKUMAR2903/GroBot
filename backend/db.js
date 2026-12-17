import { MongoClient } from 'mongodb';
import { hashPassword, getPermissionsForRole } from './auth.js';

const DEFAULT_SHOPS = [
  { shop_id: 'SHOP-001', name: 'Lakshmi Kirana & General Store', owner: 'Ramesh Nair', area: 'Indiranagar Cluster' },
  { shop_id: 'SHOP-002', name: 'Annapurna Provision Mart', owner: 'Suresh Gupta', area: 'Koramangala Cluster' },
  { shop_id: 'SHOP-003', name: 'Ganesh Super Bazar', owner: 'Mahesh Kulkarni', area: 'Jayanagar Cluster' },
  { shop_id: 'SHOP-004', name: 'Kaveri Mini Mart', owner: 'Deepak Hegde', area: 'Indiranagar Cluster' },
  { shop_id: 'SHOP-005', name: 'Balaji Grain & Grocery', owner: 'Vikram Sharma', area: 'Malleshwaram Cluster' },
  { shop_id: 'SHOP-006', name: 'Shree Sai Daily Needs', owner: 'Prakash Joshi', area: 'Koramangala Cluster' },
  { shop_id: 'SHOP-007', name: 'Narmada Kirana House', owner: 'Anita Deshmukh', area: 'Jayanagar Cluster' },
  { shop_id: 'SHOP-008', name: 'Metro Corner Groceries', owner: 'Arjun Verma', area: 'Malleshwaram Cluster' },
];

let cachedClient = globalThis.__grobotMongoClient || null;
let indexesEnsured = false;

export async function getDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('Missing MONGODB_URI environment variable.');
  }

  if (!cachedClient) {
    cachedClient = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    await cachedClient.connect();
    globalThis.__grobotMongoClient = cachedClient;
  }

  const dbName = process.env.MONGODB_DB || 'grobot_db';
  const db = cachedClient.db(dbName);

  if (!indexesEnsured) {
    indexesEnsured = true;
    await Promise.all([
      db.collection('shops').createIndex({ shop_id: 1 }, { unique: true }),
      db.collection('users').createIndex({ username: 1 }, { unique: true }),
      db.collection('users').createIndex({ email: 1 }, { unique: true, sparse: true }),
      db.collection('revoked_tokens').createIndex({ jti: 1 }, { unique: true }),
      db.collection('event_reviews').createIndex({ event_id: 1 }, { unique: true }),
      db.collection('fault_tickets').createIndex({ ticket_id: 1 }, { unique: true }),
      db.collection('pest_events').createIndex({ event_id: 1 }, { unique: true }),
      db.collection('pest_events').createIndex({ shop_id: 1, observed_at: -1 }),
    ]).catch(() => {
      indexesEnsured = false;
    });

    // Seed default 8 shop profiles if empty
    const shopCount = await db.collection('shops').countDocuments();
    if (shopCount === 0) {
      await db
        .collection('shops')
        .insertMany(DEFAULT_SHOPS.map((s) => ({ ...s, updated_at: new Date().toISOString() })))
        .catch(() => {});
    }

    // Seed default role users from .env if empty (with hashed default password)
    const userCount = await db.collection('users').countDocuments();
    if (userCount === 0) {
      const now = new Date().toISOString();
      const defaultPwdHash = hashPassword(process.env.DEFAULT_SEED_PASSWORD || 'Grobot@123');
      const seedUsers = [
        {
          user_id: 'USR-ADMIN-01',
          username: process.env.ADMIN_USERNAME || 'admin',
          name: process.env.ADMIN_NAME || 'Shubham Negi',
          email: process.env.ADMIN_EMAIL || 'admin@grobot.retail',
          role: 'admin',
          shop_id: null,
          permissions: getPermissionsForRole('admin'),
          password_hash: defaultPwdHash,
          is_active: true,
          created_at: now,
          updated_at: now,
        },
        {
          user_id: 'USR-TECH-01',
          username: 'tech01',
          name: process.env.DEFAULT_TECHNICIAN_NAME || 'Karthik Rao (Tech-01)',
          email: process.env.DEFAULT_TECHNICIAN_EMAIL || 'tech01@grobot.retail',
          phone: process.env.DEFAULT_TECHNICIAN_PHONE || '',
          role: 'technician',
          shop_id: null,
          permissions: getPermissionsForRole('technician'),
          password_hash: defaultPwdHash,
          is_active: true,
          created_at: now,
          updated_at: now,
        },
        ...DEFAULT_SHOPS.map((s) => ({
          user_id: `USR-${s.shop_id}`,
          username: s.shop_id.toLowerCase(),
          name:
            s.shop_id === (process.env.DEFAULT_SHOP_ID || 'SHOP-001')
              ? process.env.DEFAULT_SHOPKEEPER_NAME || s.owner
              : s.owner,
          email:
            s.shop_id === (process.env.DEFAULT_SHOP_ID || 'SHOP-001')
              ? process.env.DEFAULT_SHOPKEEPER_EMAIL || `${s.shop_id.toLowerCase()}@grobot.retail`
              : `${s.shop_id.toLowerCase()}@grobot.retail`,
          role: 'shopkeeper',
          shop_id: s.shop_id,
          permissions: getPermissionsForRole('shopkeeper'),
          password_hash: defaultPwdHash,
          is_active: true,
          created_at: now,
          updated_at: now,
        })),
      ];
      await db.collection('users').insertMany(seedUsers).catch(() => {});
    }
  }

  return db;
}
