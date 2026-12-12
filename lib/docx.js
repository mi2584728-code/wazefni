// ============================================================
// docx.js — توليد ملف Word (.docx) بسيط بدون أي مكتبة
// الـ docx عبارة عن ZIP فيه ملفات XML. بنبني الـ ZIP يدوياً
// (بدون ضغط) ونحسب CRC32 لكل ملف.
// ============================================================

const zlib = require('zlib');

let CRC_TABLE = null;
function crcTable() {
  if (CRC_TABLE) return CRC_TABLE;
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  CRC_TABLE = table;
  return table;
}

function crc32(buf) {
  const table = crcTable();
  let crc = -1;
  for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff];
  return (crc ^ -1) >>> 0;
}

function zip(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  files.forEach(function (f) {
    const name = Buffer.from(f.name, 'utf8');
    const data = Buffer.from(f.data, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, name, data);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(0, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(data.length, 20);
    cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(name.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    central.push(cd, name);
    offset += local.length + name.length + data.length;
  });
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([Buffer.concat(chunks), centralBuf, end]);
}

function esc(v) {
  return String(v === undefined || v === null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function paragraph(text, opts) {
  const o = opts || {};
  const bold = o.bold ? '<w:b/>' : '';
  const size = o.size || 22;
  const color = o.color ? '<w:color w:val="' + o.color + '"/>' : '';
  const align = o.align ? '<w:jc w:val="' + o.align + '"/>' : '';
  return '<w:p><w:pPr>' + align + '<w:spacing w:after="80"/></w:pPr>' +
    '<w:r><w:rPr>' + bold + color + '<w:sz w:val="' + size + '"/><w:rtl/></w:rPr>' +
    '<w:t xml:space="preserve">' + esc(text) + '</w:t></w:r></w:p>';
}

function heading(text) {
  return paragraph(text, { bold: true, size: 28, color: '0B6553' });
}

function cvDocx(user) {
  const parts = [];
  parts.push(paragraph(user.name, { bold: true, size: 36, color: '0B6553' }));
  if (user.title) parts.push(paragraph(user.title, { size: 24 }));
  const contact = [user.city, user.phone, user.email].filter(Boolean).join(' · ');
  if (contact) parts.push(paragraph(contact, { size: 18 }));
  if (user.bio) { parts.push(heading('نبذة')); parts.push(paragraph(user.bio)); }
  if ((user.skills || []).length) { parts.push(heading('المهارات')); parts.push(paragraph(user.skills.join(' · '))); }
  if ((user.experience || []).length) {
    parts.push(heading('الخبرة العملية'));
    user.experience.forEach(function (e) {
      parts.push(paragraph((e.role || '') + ' — ' + (e.company || '') + ' (' + (e.from || '') + ' - ' + (e.current ? 'الآن' : (e.to || '')) + ')', { bold: true }));
      if (e.desc) parts.push(paragraph(e.desc, { size: 20 }));
    });
  }
  if ((user.education || []).length) {
    parts.push(heading('التعليم'));
    user.education.forEach(function (e) {
      parts.push(paragraph((e.degree || '') + ' — ' + (e.school || '') + ' (' + (e.from || '') + ' - ' + (e.to || '') + ')'));
    });
  }
  if ((user.certifications || []).length) {
    parts.push(heading('الشهادات والدورات'));
    user.certifications.forEach(function (c) {
      parts.push(paragraph(c.name + (c.issuer ? ' — ' + c.issuer : '') + (c.year ? ' (' + c.year + ')' : '')));
    });
  }
  if ((user.links || []).length) {
    parts.push(heading('روابط'));
    user.links.forEach(function (l) { parts.push(paragraph((l.label || '') + ': ' + (l.url || ''))); });
  }

  const document = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:body>' + parts.join('') +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr>' +
    '</w:body></w:document>';

  const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '</Types>';

  const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>';

  return zip([
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rels },
    { name: 'word/document.xml', data: document }
  ]);
}

module.exports = { cvDocx, zip, crc32 };
