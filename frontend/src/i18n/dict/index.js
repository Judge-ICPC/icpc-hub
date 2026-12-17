import shell from './shell.js';
import landing from './landing.js';
import login from './login.js';
import problembank from './problembank.js';
import coach from './coach.js';
import profile from './profile.js';
import live from './live.js';
import solve from './solve.js';
import data from './data.js';
import admin from './admin.js';
import community from './community.js';
import legal from './legal.js';
import spacedReview from './spacedReview.js';
import tools from './tools.js';
import workspace from './workspace.js';
import cfpostmortem from './cfpostmortem.js';
import apiErrors from './apiErrors.js';
import duel from './duel.js';

// قاموس طبقة الهيكل: اللي بيستخدمه التطبيق من أول رسم. باقي المجموعات
// (practice، reviews، submissions، skillmap…) بتتحمّل مع صفحتها — انظر layers.js.
export const EN_DICT = Object.assign({}, admin, apiErrors, cfpostmortem, coach, community, data, duel, landing, legal, live, login, problembank, profile, shell, solve, spacedReview, tools, workspace);
