#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const USAGE = `Usage: node check-typos.js [--check] [--json] [--fix] [--fail-on=hard|advisory|none] <file|dir...>

确定性错别字检查（只报告，不改稿；加 --fix 才自动改）——给「审核校正」补上最容易漏的一类：
  - 词级错别字（成语/常用词）：如「按步就班」「迫不急待」「再接再励」「好象」「帐号」——命中即报硬错
  - 易混字（需看上下文、不敢自动改）：如「做为」「部份」「象样」「反应出」「必需要」——只提示
  - 港台写法（「做为」「部份」「藉口」「瞭解」「傢俱」）只给提示，港台稿件可忽略

词表规模：硬错词级约 290 条、上下文硬错 7 条、易混/港台提示 8 条；只收「错形本身不是合法词」的条目，
像「曼延」「狼籍」「热中」「倒楣」「倍受」这类两可写法不收，避免误报。

--fix 只替换硬错词级条目（保留原文其余不动），替换前会打印改了什么。
白名单：在项目根目录放 .typo-whitelist，一行一个词/片段，命中的行整行跳过（用于人名、方言、刻意写法）。

--check 有硬错时退出 1；--fail-on=advisory 连提示也算失败；默认只报告不退出非零。`;

// 词级错别字：命中即硬错，--fix 可自动替换。
const WORD_PAIRS = [
  ['按步就班', '按部就班'],
  ['迫不急待', '迫不及待'],
  ['再接再励', '再接再厉'],
  ['一愁莫展', '一筹莫展'],
  ['走头无路', '走投无路'],
  ['甘败下风', '甘拜下风'],
  ['自抱自弃', '自暴自弃'],
  ['变本加利', '变本加厉'],
  ['不径而走', '不胫而走'],
  ['出奇不意', '出其不意'],
  ['穿流不息', '川流不息'],
  ['谈笑风声', '谈笑风生'],
  ['心心相映', '心心相印'],
  ['世外桃园', '世外桃源'],
  ['旁证博引', '旁征博引'],
  ['默守成规', '墨守成规'],
  ['黄梁一梦', '黄粱一梦'],
  ['美仑美奂', '美轮美奂'],
  ['弱不经风', '弱不禁风'],
  ['声名雀起', '声名鹊起'],
  ['相形见拙', '相形见绌'],
  ['一诺千斤', '一诺千金'],
  ['有持无恐', '有恃无恐'],
  ['再劫难逃', '在劫难逃'],
  ['仗义直言', '仗义执言'],
  ['直接了当', '直截了当'],
  ['蛛丝蚂迹', '蛛丝马迹'],
  ['坐无虚席', '座无虚席'],
  ['明火执杖', '明火执仗'],
  ['人才倍出', '人才辈出'],
  ['融汇贯通', '融会贯通'],
  ['张灯结采', '张灯结彩'],
  ['披星带月', '披星戴月'],
  ['一股作气', '一鼓作气'],
  ['不记其数', '不计其数'],
  ['不醒人事', '不省人事'],
  ['病入膏盲', '病入膏肓'],
  ['鬼鬼崇崇', '鬼鬼祟祟'],
  ['汗流夹背', '汗流浃背'],
  ['换然一新', '焕然一新'],
  ['破斧沉舟', '破釜沉舟'],
  ['契而不舍', '锲而不舍'],
  ['真知卓见', '真知灼见'],
  ['挺而走险', '铤而走险'],
  ['滥芋充数', '滥竽充数'],
  ['烩炙人口', '脍炙人口'],
  ['纷至踏来', '纷至沓来'],
  ['暗然失色', '黯然失色'],
  ['心无旁鹜', '心无旁骛'],
  ['好高鹜远', '好高骛远'],
  ['蜂涌而至', '蜂拥而至'],
  ['陈词烂调', '陈词滥调'],
  ['提心掉胆', '提心吊胆'],
  ['天翻地复', '天翻地覆'],
  ['晃然大悟', '恍然大悟'],
  ['追悔莫急', '追悔莫及'],
  ['再所不惜', '在所不惜'],
  ['再所不辞', '在所不辞'],
  ['凭心而论', '平心而论'],
  ['震憾', '震撼'],
  ['遗撼', '遗憾'],
  ['暴燥', '暴躁'],
  ['急燥', '急躁'],
  ['幅射', '辐射'],
  ['峻工', '竣工'],
  ['决择', '抉择'],
  ['脉博', '脉搏'],
  ['搏奕', '博弈'],
  ['松泄', '松懈'],
  ['精萃', '精粹'],
  ['气慨', '气概'],
  ['风彩', '风采'],
  ['凑和', '凑合'],
  ['寒喧', '寒暄'],
  ['宣泻', '宣泄'],
  ['冒味', '冒昧'],
  ['针贬', '针砭'],
  ['磋跎', '蹉跎'],
  ['垫伏', '蛰伏'],
  ['膺品', '赝品'],
  ['帐号', '账号'],
  ['帐本', '账本'],
  ['结帐', '结账'],
  ['算帐', '算账'],
  ['欠帐', '欠账'],
  ['对帐', '对账'],
  ['记帐', '记账'],
  ['还帐', '还账'],
  ['赖帐', '赖账'],
  ['转帐', '转账'],
  ['查帐', '查账'],
  ['帐单', '账单'],
  ['帐目', '账目'],
  ['帐款', '账款'],
  ['既使', '即使'],
  ['必须品', '必需品'],
  ['座落', '坐落'],
  ['安份', '安分'],
  ['安祥', '安详'],
  ['按耐', '按捺'],
  ['按排', '安排'],
  ['按磨', '按摩'],
  ['翱游', '遨游'],
  ['遨翔', '翱翔'],
  ['澳州', '澳洲'],
  ['哀声叹气', '唉声叹气'],
  ['爱不失手', '爱不释手'],
  ['爱乌及屋', '爱屋及乌'],
  ['敖敖待哺', '嗷嗷待哺'],
  ['暗然泪下', '黯然泪下'],
  ['暗然神伤', '黯然神伤'],
  ['傲游', '遨游'],
  ['白晰', '白皙'],
  ['搬门弄斧', '班门弄斧'],
  ['斑阑', '斑斓'],
  ['报筹', '报酬'],
  ['辈份', '辈分'],
  ['本份', '本分'],
  ['必竟', '毕竟'],
  ['辩认', '辨认'],
  ['辩子', '辫子'],
  ['辩别', '辨别'],
  ['别出新裁', '别出心裁'],
  ['频临', '濒临'],
  ['冰厢', '冰箱'],
  ['波滔汹涌', '波涛汹涌'],
  ['不卑不抗', '不卑不亢'],
  ['不容质疑', '不容置疑'],
  ['不修篇幅', '不修边幅'],
  ['步履维坚', '步履维艰'],
  ['部暑', '部署'],
  ['布署', '部署'],
  ['仓慌', '仓皇'],
  ['苍桑', '沧桑'],
  ['藏污纳诟', '藏污纳垢'],
  ['草管人命', '草菅人命'],
  ['查觉', '察觉'],
  ['长嘘短叹', '长吁短叹'],
  ['敞蓬车', '敞篷车'],
  ['朝庭', '朝廷'],
  ['沉缅', '沉湎'],
  ['呈能', '逞能'],
  ['城皇庙', '城隍庙'],
  ['驰聘', '驰骋'],
  ['叱诧风云', '叱咤风云'],
  ['充份', '充分'],
  ['出谋画策', '出谋划策'],
  ['吹毛求次', '吹毛求疵'],
  ['唇枪舌箭', '唇枪舌剑'],
  ['粗旷', '粗犷'],
  ['璀灿', '璀璨'],
  ['错落有至', '错落有致'],
  ['打报不平', '打抱不平'],
  ['大才小用', '大材小用'],
  ['大放獗词', '大放厥词'],
  ['大名顶顶', '大名鼎鼎'],
  ['大相径廷', '大相径庭'],
  ['待慢', '怠慢'],
  ['担搁', '耽搁'],
  ['得不尝失', '得不偿失'],
  ['低毁', '诋毁'],
  ['抵毁', '诋毁'],
  ['谛造', '缔造'],
  ['掂记', '惦记'],
  ['凋蔽', '凋敝'],
  ['丢三拉四', '丢三落四'],
  ['东施效频', '东施效颦'],
  ['独挡一面', '独当一面'],
  ['对恃', '对峙'],
  ['翻天复地', '翻天覆地'],
  ['翻来复去', '翻来覆去'],
  ['防碍', '妨碍'],
  ['飞扬拔扈', '飞扬跋扈'],
  ['分道扬镖', '分道扬镳'],
  ['分廷抗礼', '分庭抗礼'],
  ['奋不顾生', '奋不顾身'],
  ['愤发图强', '奋发图强'],
  ['风糜一时', '风靡一时'],
  ['风声鹤泪', '风声鹤唳'],
  ['付庸风雅', '附庸风雅'],
  ['富丽堂煌', '富丽堂皇'],
  ['甘之如怡', '甘之如饴'],
  ['高屋建翎', '高屋建瓴'],
  ['各抒已见', '各抒己见'],
  ['功亏一溃', '功亏一篑'],
  ['估名钓誉', '沽名钓誉'],
  ['骨梗在喉', '骨鲠在喉'],
  ['关怀倍至', '关怀备至'],
  ['鬼斧神功', '鬼斧神工'],
  ['过尤不及', '过犹不及'],
  ['含辛如苦', '含辛茹苦'],
  ['合盘托出', '和盘托出'],
  ['和霭可亲', '和蔼可亲'],
  ['和协', '和谐'],
  ['后患无究', '后患无穷'],
  ['呼之既出', '呼之欲出'],
  ['虎据龙盘', '虎踞龙盘'],
  ['花团锦族', '花团锦簇'],
  ['黄梁美梦', '黄粱美梦'],
  ['恍然大误', '恍然大悟'],
  ['如火如茶', '如火如荼'],
  ['饥肠鹿鹿', '饥肠辘辘'],
  ['激流勇退', '急流勇退'],
  ['既往不究', '既往不咎'],
  ['既将', '即将'],
  ['既便', '即便'],
  ['坚苦朴素', '艰苦朴素'],
  ['坚难', '艰难'],
  ['剑拔驽张', '剑拔弩张'],
  ['娇揉造作', '矫揉造作'],
  ['骄生惯养', '娇生惯养'],
  ['桀傲不驯', '桀骜不驯'],
  ['金榜提名', '金榜题名'],
  ['金壁辉煌', '金碧辉煌'],
  ['金钢钻', '金刚钻'],
  ['惊滔骇浪', '惊涛骇浪'],
  ['竞竞业业', '兢兢业业'],
  ['究竞', '究竟'],
  ['炯然不同', '迥然不同'],
  ['举一返三', '举一反三'],
  ['举足轻种', '举足轻重'],
  ['据理力挣', '据理力争'],
  ['开城布公', '开诚布公'],
  ['开天劈地', '开天辟地'],
  ['慨慷', '慷慨'],
  ['克敌致胜', '克敌制胜'],
  ['刻骨明心', '刻骨铭心'],
  ['苦心孤旨', '苦心孤诣'],
  ['旷日持九', '旷日持久'],
  ['浪废', '浪费'],
  ['老奸巨滑', '老奸巨猾'],
  ['礼上往来', '礼尚往来'],
  ['历害', '厉害'],
  ['厉精图治', '励精图治'],
  ['励兵秣马', '厉兵秣马'],
  ['连篇累读', '连篇累牍'],
  ['良秀不齐', '良莠不齐'],
  ['两全齐美', '两全其美'],
  ['廖廖无几', '寥寥无几'],
  ['伶牙利齿', '伶牙俐齿'],
  ['另辟溪径', '另辟蹊径'],
  ['留恋忘返', '流连忘返'],
  ['龙盘虎据', '龙盘虎踞'],
  ['漏习', '陋习'],
  ['绿树成萌', '绿树成荫'],
  ['略胜一畴', '略胜一筹'],
  ['毛骨耸然', '毛骨悚然'],
  ['靡烂', '糜烂'],
  ['密诀', '秘诀'],
  ['面面具到', '面面俱到'],
  ['名列前矛', '名列前茅'],
  ['明辩是非', '明辨是非'],
  ['磨拳擦掌', '摩拳擦掌'],
  ['目不遐接', '目不暇接'],
  ['赔尝', '赔偿'],
  ['疲备', '疲惫'],
  ['飘缈', '缥缈'],
  ['迫在眉捷', '迫在眉睫'],
  ['扑溯迷离', '扑朔迷离'],
  ['其貌不杨', '其貌不扬'],
  ['气势凶凶', '气势汹汹'],
  ['千锤百练', '千锤百炼'],
  ['巧夺天功', '巧夺天工'],
  ['轻歌慢舞', '轻歌曼舞'],
  ['青出于兰', '青出于蓝'],
  ['清沏', '清澈'],
  ['情不自尽', '情不自禁'],
  ['趋之若骛', '趋之若鹜'],
  ['全神灌注', '全神贯注'],
  ['如雷灌耳', '如雷贯耳'],
  ['如法泡制', '如法炮制'],
  ['三顾茅芦', '三顾茅庐'],
  ['山青水秀', '山清水秀'],
  ['奢移', '奢侈'],
  ['声撕力竭', '声嘶力竭'],
  ['拾人牙惠', '拾人牙慧'],
  ['疏峻', '疏浚'],
  ['司空见贯', '司空见惯'],
  ['螳臂挡车', '螳臂当车'],
  ['同仇敌慨', '同仇敌忾'],
  ['误入岐途', '误入歧途'],
  ['兴高彩烈', '兴高采烈'],
  ['张慌失措', '张皇失措'],
  ['指手划脚', '指手画脚'],
  ['中流抵柱', '中流砥柱'],
  ['一触既发', '一触即发'],
  ['跃跃欲事', '跃跃欲试'],
  ['不屑一故', '不屑一顾'],
  ['可望不可既', '可望不可即'],
  ['满不在呼', '满不在乎'],
  ['无法自拨', '无法自拔'],
  ['渲泄', '宣泄'],
  ['汇萃', '荟萃'],
  ['发韧', '发轫'],
  ['阿谀奉迎', '阿谀奉承'],
  ['座镇', '坐镇'],
];

// 带上下文的硬错（正则）：避开「景象是」「按装修」这类误伤，不自动改。
const CONTEXT_HARD = [
  { re: /(?<![景象印影形现对抽])好象/g, right: '好像', label: '「好象」应为「好像」' },
  { re: /(?<![景象印影形现对抽])象是/g, right: '像是', label: '表示「像」时用「像是」', skipIf: /（→|应为|改「/ },
  { re: /(?<![景象印影形现对抽])象个/g, right: '像个', label: '表示「像」时用「像个」' },
  { re: /(?<![景象印影形现对抽])象话/g, right: '像话', label: '表示「像」时用「像话」' },
  { re: /(?<![可所加予难足])以经/g, right: '已经', label: '「以经」应为「已经」' },
  { re: /(?<![早而不])已后/g, right: '以后', label: '「已后」应为「以后」' },
  { re: /按装(?![修潢饰])/g, right: '安装', label: '「按装」应为「安装」' },
];

// 易混字：只提示，不自动改（要看上下文或本就两可）。
const ADVISORY_PAIRS = [
  ['做为', '作为', '「做为」是港台写法，简体一般用「作为」（港台稿件可忽略）'],
  ['藉口', '借口', '「藉口」是港台写法，简体一般用「借口」（港台稿件可忽略）'],
  ['瞭解', '了解', '「瞭解」是港台写法，简体一般用「了解」（港台稿件可忽略）'],
  ['傢俱', '家具', '「傢俱」是港台写法，简体一般用「家具」（港台稿件可忽略）'],
  ['部份', '部分', '「部份」是港台写法，简体一般用「部分」（港台稿件可忽略）'],
  ['象样', '像样', '表示「像」的意思时用「像样」'],
  ['反应出', '反映出', '「反映出」表示呈现，「反应」是回应'],
  ['必需要', '必须要', '「必须要」用「须」'],
];

function parseArgs(argv) {
  const opts = { check: false, json: false, fix: false, failOn: 'hard', files: [] };
  for (const arg of argv) {
    if (arg === '--check') opts.check = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--fix') opts.fix = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg.startsWith('--fail-on=')) {
      const v = arg.slice('--fail-on='.length);
      if (!['hard', 'advisory', 'none'].includes(v)) { console.error(`--fail-on 只接受 hard|advisory|none：${v}`); process.exit(2); }
      opts.failOn = v;
    } else if (arg.startsWith('-')) { console.error(`未知参数：${arg}`); process.exit(2); }
    else opts.files.push(arg);
  }
  return opts;
}

function collectFiles(inputs) {
  const out = [];
  for (const input of inputs) {
    const p = path.resolve(input);
    if (!fs.existsSync(p)) continue;
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      for (const name of fs.readdirSync(p)) {
        if (name.startsWith('.')) continue;
        out.push(...collectFiles([path.join(p, name)]));
      }
    } else if (/\.(md|txt)$/i.test(p)) {
      out.push(p);
    }
  }
  return out;
}

function loadWhitelist(dir) {
  const words = new Set();
  let cur = dir;
  for (let i = 0; i < 6; i++) {
    const file = path.join(cur, '.typo-whitelist');
    if (fs.existsSync(file)) {
      for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
        const w = raw.trim();
        if (w && !w.startsWith('#')) words.add(w);
      }
      break;
    }
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return words;
}

function excerpt(line) {
  return line.length <= 60 ? line : `${line.slice(0, 57)}...`;
}

function checkFile(file, whitelist) {
  const findings = [];
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, idx) => {
    if (!line.trim()) return;
    for (const w of whitelist) {
      if (line.includes(w)) return;
    }
    for (const [wrong, right] of WORD_PAIRS) {
      let from = 0;
      while (true) {
        const at = line.indexOf(wrong, from);
        if (at === -1) break;
        findings.push({
          file, line: idx + 1, id: 'typo', severity: 'hard',
          message: `错别字：「${wrong}」应为「${right}」`, excerpt: excerpt(line),
        });
        from = at + wrong.length;
      }
    }
    for (const rule of CONTEXT_HARD) {
      if (rule.skipIf && rule.skipIf.test(line)) continue;
      rule.re.lastIndex = 0;
      while (rule.re.test(line)) {
        findings.push({
          file, line: idx + 1, id: 'typo-context', severity: 'hard',
          message: `${rule.label}（→「${rule.right}」）`, excerpt: excerpt(line),
        });
        break;
      }
    }
    for (const [wrong, right, why] of ADVISORY_PAIRS) {
      if (line.includes(wrong)) {
        findings.push({
          file, line: idx + 1, id: 'typo-mixed', severity: 'advisory',
          message: `${why}（「${wrong}」→「${right}」）`, excerpt: excerpt(line),
        });
      }
    }
  });
  return findings;
}

function fixFile(file) {
  let text = fs.readFileSync(file, 'utf8');
  let count = 0;
  for (const [wrong, right] of WORD_PAIRS) {
    if (!text.includes(wrong)) continue;
    const parts = text.split(wrong);
    count += parts.length - 1;
    text = parts.join(right);
  }
  if (count > 0) fs.writeFileSync(file, text, 'utf8');
  return count;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || opts.files.length === 0) { console.log(USAGE); process.exit(0); }
  const files = collectFiles(opts.files);
  if (files.length === 0) { console.error('没有找到 .md / .txt 文件'); process.exit(2); }

  if (opts.fix) {
    let total = 0;
    for (const file of files) {
      const n = fixFile(file);
      if (n > 0) { console.log(`已改 ${path.relative(process.cwd(), file)}：${n} 处`); total += n; }
    }
    console.log(`check-typos --fix：共替换 ${total} 处`);
    if (total === 0) console.log('没有需要替换的词级错别字');
    process.exit(0);
  }

  const whitelist = loadWhitelist(process.cwd());
  const findings = [];
  for (const file of files) findings.push(...checkFile(file, whitelist));
  findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);

  if (opts.json) {
    console.log(JSON.stringify({ files: files.length, hard: findings.filter(f => f.severity === 'hard').length, advisory: findings.filter(f => f.severity === 'advisory').length, findings }, null, 2));
  } else {
    for (const f of findings) {
      console.log(`[${f.severity === 'hard' ? '硬错' : '提示'}] ${path.relative(process.cwd(), f.file)}:${f.line} ${f.id} — ${f.message}`);
      console.log(`        ${f.excerpt}`);
    }
    const hard = findings.filter(f => f.severity === 'hard').length;
    const adv = findings.filter(f => f.severity === 'advisory').length;
    console.log(`check-typos: ${hard} 处硬错 / ${adv} 处提示（检查了 ${files.length} 个文件）`);
  }

  if (opts.failOn === 'none') process.exit(0);
  const hard = findings.some(f => f.severity === 'hard');
  const adv = findings.some(f => f.severity === 'advisory');
  if (opts.check && (hard || (opts.failOn === 'advisory' && adv))) process.exit(1);
  process.exit(0);
}

if (require.main === module) main();
module.exports = { WORD_PAIRS, CONTEXT_HARD, ADVISORY_PAIRS };
