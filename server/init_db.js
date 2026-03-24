const pool = require('./db');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function executeSchema() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  try {
    console.log('Connecting to database...');
    await pool.query(schemaSql);
    console.log('✅ Schema applied successfully!');
  } catch(e) {
    console.error('❌ Schema error:', e.message);
  } finally {
    await pool.end();
  }
}

executeSchema();
