import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DEVELOPERS_CONTENT } from './developersContent.js';

const LANGS = ['ar', 'en'];

function readAllowedImgOrigins() {
  const vercelConfig = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  const headers = vercelConfig.headers?.flatMap((entry) => entry.headers ?? []) ?? [];
  const csp = headers.find((h) => h.key.toLowerCase() === 'content-security-policy')?.value ?? '';
  const imgSrc = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('img-src '));
  return new Set((imgSrc ?? '').split(/\s+/).slice(1));
}

function assertLocalBrandAsset(assetPath, label) {
  assert.match(assetPath, /^\/brand\/[\w.-]+$/, `${label}: مسار شعار محلي صالح`);
  const fileUrl = new URL(`../../public${assetPath}`, import.meta.url);
  assert.ok(existsSync(fileUrl), `${label}: الملف مش موجود (${assetPath})`);
}

/**
 * النسختين لازم يكونوا نفس الشكل: نفس عدد الأعضاء ونفس ترتيبهم. المقابض
 * واللينكات والأفاتارات لازم تبقى زي ما هي في اللغتين (بيانات عرض، مش
 * نصوص بتترجم).
 */
test('النسختين العربية والإنجليزية بنفس الهيكل', () => {
  const ar = DEVELOPERS_CONTENT.ar;
  const en = DEVELOPERS_CONTENT.en;

  assert.equal(ar.members.length, en.members.length, 'عدد الأعضاء');
  assert.equal(ar.members.length, 3, 'الفريق تلاتة أشخاص');
  assert.equal(ar.repoUrl, undefined, 'لا يوجد رابط مستودع/open source');
  assert.equal(en.repoUrl, undefined, 'لا يوجد رابط مستودع/open source');

  const ids = new Set();
  const handles = new Set();
  const avatarUrls = new Set();

  ar.members.forEach((member, i) => {
    const other = en.members[i];
    assert.ok(!ids.has(member.id), `تكرار معرّف العضو ${member.id}`);
    assert.ok(!handles.has(member.handle), `تكرار مقبض العضو ${member.handle}`);
    assert.ok(!avatarUrls.has(member.avatarUrl), `تكرار أفاتار العضو ${member.id}`);
    ids.add(member.id);
    handles.add(member.handle);
    avatarUrls.add(member.avatarUrl);

    assert.equal(member.id, other.id, `ترتيب العضو رقم ${i}`);
    assert.equal(member.leader, other.leader, `قائد الفريق رقم ${i}`);
    assert.equal(member.handle, other.handle, `مقبض العضو ${member.id}`);
    assert.equal(member.title, other.title, `عنوان العضو ${member.id} لازم يبقى زي ما هو في اللغتين`);
    assert.equal(member.org, other.org, `دور/فريق العضو ${member.id}`);
    assert.equal(member.profileUrl, other.profileUrl, `رابط العضو ${member.id}`);
    assert.equal(member.avatarUrl, other.avatarUrl, `أفاتار العضو ${member.id}`);
    assert.equal(member.ring, other.ring, `لون رينج العضو ${member.id}`);
    assert.equal(Boolean(member.bio), Boolean(other.bio), `وجود bio للعضو ${member.id}`);
    assert.deepEqual(member.tags ?? [], other.tags ?? [], `مهارات العضو ${member.id}`);
    assert.deepEqual(member.featuredLinks ?? [], other.featuredLinks ?? [], `روابط العضو المميزة ${member.id}`);
    assert.deepEqual(member.links ?? [], other.links ?? [], `روابط العضو ${member.id}`);
  });
});

test('فيه قائد فريق واحد بالظبط', () => {
  for (const lang of LANGS) {
    const leaders = DEVELOPERS_CONTENT[lang].members.filter((member) => member.leader);
    assert.equal(leaders.length, 1, `${lang}: قائد واحد فقط`);
    assert.equal(leaders[0].id, 'mariam', `${lang}: القائد هو العضو الأول`);
  }
});

test('كل عضو ليه title من غير نص فاضي ولا جملة 7lf المحذوفة', () => {
  for (const lang of LANGS) {
    const c = DEVELOPERS_CONTENT[lang];
    const strings = [
      c.badge, c.title, c.lead, c.meta, c.teamHeading, c.leaderLabel,
      c.newTabHint, c.project.title, c.project.intro,
    ];
    for (const member of c.members) {
      strings.push(member.name, member.latinName, member.title);
      if (member.org !== undefined) strings.push(member.org);
      if (member.bio !== undefined) {
        strings.push(member.bio);
        assert.doesNotMatch(member.bio, /يعمل باسم\s*7lf|known as\s*7lf/i, `${lang}: ${member.id} bio`);
      }
      for (const tag of member.tags ?? []) strings.push(tag);
      for (const link of [...(member.featuredLinks ?? []), ...(member.links ?? [])]) {
        strings.push(link.id, link.label, link.url);
      }
      assert.ok(member.title.trim().length > 0, `${lang}: ${member.id} من غير title`);
    }
    strings.forEach((value, i) => {
      assert.equal(typeof value, 'string', `${lang} #${i} نوع`);
      assert.ok(value.trim().length > 0, `${lang} #${i} نص فاضي`);
    });
  }
});

test('لينكات وأفاتارات GitHub والشعارات المحلية صالحة ومتوافقة مع CSP', () => {
  const allowedOrigins = readAllowedImgOrigins();

  for (const lang of LANGS) {
    const c = DEVELOPERS_CONTENT[lang];

    for (const member of c.members) {
      assert.match(member.handle, /^[\w-]+$/, `${lang}: ${member.handle} مقبض صالح`);
      assert.equal(
        member.profileUrl,
        `https://github.com/${member.handle}`,
        `${lang}: رابط البروفايل لازم يطابق المقبض`,
      );
      assert.match(
        member.avatarUrl,
        /^https:\/\/avatars\.githubusercontent\.com\/u\/\d+\?s=240&v=4$/,
        `${lang}: أفاتار ${member.handle}`,
      );
      const avatarOrigin = new URL(member.avatarUrl).origin;
      assert.ok(
        allowedOrigins.has(avatarOrigin),
        `${lang}: ${avatarOrigin} مش مسموح بيه في img-src داخل vercel.json`,
      );
      assert.match(member.ring, /^#[0-9A-F]{6}$/i, `${lang}: لون رينج ${member.handle}`);

      const seenIds = new Set();
      const seenUrls = new Set();
      for (const link of [...(member.featuredLinks ?? []), ...(member.links ?? [])]) {
        assert.match(link.url, /^https:\/\/.+/, `${lang}: رابط غير آمن ${link.url}`);
        assert.ok(!seenIds.has(link.id), `${lang}: تكرار معرّف رابط ${link.id}`);
        assert.ok(!seenUrls.has(link.url), `${lang}: تكرار رابط ${link.url}`);
        seenIds.add(link.id);
        seenUrls.add(link.url);

        if (link.logo) assertLocalBrandAsset(link.logo, `${lang}:${link.id}`);
        if (link.logoLight) assertLocalBrandAsset(link.logoLight, `${lang}:${link.id}:light`);
        if (link.logoDark) assertLocalBrandAsset(link.logoDark, `${lang}:${link.id}:dark`);
      }
    }
  }
});
