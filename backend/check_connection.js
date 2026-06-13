/**
 * Quick DB + ENV connection checker
 * Run: node check_connection.js
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const config = {
  host:     process.env.DB_HOST     || '127.0.0.1',
  port:     parseInt(process.env.DB_PORT || '3306'),
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASS     || '',
  database: process.env.DB_NAME     || 'pc_alley_db',
  connectTimeout: 5000,
};

console.log('\n=================================================');
console.log('         PC ALLEY — Connection Checker');
console.log('=================================================');
console.log('\n[.ENV VALUES LOADED]');
console.log(`  PORT          : ${process.env.PORT}`);
console.log(`  DB_HOST       : ${config.host}`);
console.log(`  DB_PORT       : ${config.port}`);
console.log(`  DB_USER       : ${config.user}`);
console.log(`  DB_PASS       : ${config.password === '' ? '(empty - XAMPP default)' : '(set)'}`);
console.log(`  DB_NAME       : ${config.database}`);
console.log(`  JWT_SECRET    : ${process.env.JWT_SECRET ? process.env.JWT_SECRET.substring(0, 8) + '...' : 'MISSING ❌'}`);
console.log(`  FRONTEND_URLS : ${process.env.FRONTEND_URLS || process.env.FRONTEND_URL || 'not set'}`);

async function checkConnection() {
  let conn;
  try {
    console.log('\n[MYSQL] Connecting to database...');
    conn = await mysql.createConnection(config);

    const [versionRows] = await conn.execute('SELECT VERSION() AS version');
    console.log(`  ✅ MySQL is RUNNING — Version: ${versionRows[0].version}`);

    const [dbRows] = await conn.execute(`SHOW DATABASES LIKE '${config.database}'`);
    if (dbRows.length > 0) {
      console.log(`  ✅ Database '${config.database}' EXISTS`);
    } else {
      console.log(`  ❌ Database '${config.database}' NOT FOUND`);
    }

    const [tableRows] = await conn.execute(`
      SELECT TABLE_NAME 
      FROM information_schema.TABLES 
      WHERE TABLE_SCHEMA = '${config.database}'
      ORDER BY TABLE_NAME
    `);

    if (tableRows.length > 0) {
      console.log(`  ✅ Tables found (${tableRows.length} total):`);
      tableRows.forEach(row => console.log(`     → ${row.TABLE_NAME}`));
    } else {
      console.log(`  ⚠️  No tables found in '${config.database}' — may need to run migrations.`);
    }

    console.log('\n[RESULT] ✅ Everything is connected and working!\n');
    console.log('=================================================\n');
  } catch (err) {
    console.log(`\n  ❌ CONNECTION FAILED: ${err.message}`);
    if (err.code === 'ECONNREFUSED') {
      console.log('  ⚠️  MySQL is NOT running. Please start XAMPP and turn on MySQL.');
    } else if (err.code === 'ER_ACCESS_DENIED_ERROR') {
      console.log('  ⚠️  Wrong username or password in your .env file.');
    } else if (err.code === 'ER_BAD_DB_ERROR') {
      console.log(`  ⚠️  Database '${config.database}' does not exist. Create it in phpMyAdmin.`);
    }
    console.log('\n[RESULT] ❌ Connection check FAILED.\n');
    console.log('=================================================\n');
  } finally {
    if (conn) await conn.end();
  }
}

checkConnection();
