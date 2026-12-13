#!/usr/bin/env node
// ============================================================
// generate-data.js — تشغيل مولّد البيانات من سطر الأوامر (بند ٤٨٨)
// الاستخدام: node scripts/generate-data.js [عدد الباحثين] [عدد الوظائف] [عدد الطلبات] [البذرة]
// مثال: node scripts/generate-data.js 500 200 1500 7
// ============================================================

const store = require('../lib/store');
const seed = require('../lib/seed');
const { generate } = require('../lib/generator');

const seekers = parseInt(process.argv[2], 10) || 200;
const jobs = parseInt(process.argv[3], 10) || 50;
const applications = parseInt(process.argv[4], 10) || 500;
const seedValue = parseInt(process.argv[5], 10) || 42;

const db = store.init(seed.seed);
const before = {
  users: db.users.length, jobs: db.jobs.length, applications: db.applications.length
};
const made = generate(db, { seekers: seekers, jobs: jobs, applications: applications, seed: seedValue });
store.saveNow();

console.log('اتضاف:', JSON.stringify(made));
console.log('قبل:', JSON.stringify(before));
console.log('بعد:', JSON.stringify({
  users: db.users.length, jobs: db.jobs.length, applications: db.applications.length
}));
console.log('كل الحسابات المولّدة كلمة مرورها: demo1234');
