/* Looking for a vehicle by what somebody types: its name, its make (in Chinese too), its engine. Several words must all be there, in any order; spaces, hyphens and accents make no difference */
const MAKES = {
  Honda: '本田', Yamaha: '山葉 雅馬哈', SYM: '三陽', KYMCO: '光陽', Vespa: '偉士牌', Kawasaki: '川崎', 'Harley-Davidson': '哈雷', Ducati: '杜卡迪', Suzuki: '鈴木', BMW: '寶馬', Triumph: '凱旋', Aprilia: '阿普利亞', 'MV Agusta': '奧古斯塔', Indian: '印地安', 'Royal Enfield': '皇家恩菲爾德', 'Moto Guzzi': '古茲', Nissan: '日產 裕隆', Subaru: '速霸陸 斯巴魯', Audi: '奧迪', Chevrolet: '雪佛蘭', Porsche: '保時捷', Ferrari: '法拉利', Lexus: '凌志 雷克薩斯', Toyota: '豐田', Mazda: '馬自達', VW: 'Volkswagen 福斯 大眾', Mitsubishi: '三菱', Ford: '福特', Lamborghini: '藍寶堅尼 蘭博基尼'
}, KINDS = { moto: '機車', bike: '重機', car: '汽車' };
/* whoever types simplified characters finds the same: pairs of simplified and traditional */
const SAME = new Map('叶葉马馬阳陽伟偉铃鈴宝寶凯凱亚亞奥奧尔爾兹茲产產陆陸鲁魯兰蘭时時达達众眾萨薩丰豐蓝藍坚堅单單双雙对對卧臥涡渦轮輪并並气氣转轉动動车車机機冲衝战戰劲勁环環档檔点點横橫铃鈴'.match(/../gu).map(s => [...s]));
const flat = s => [...s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()].map(c => SAME.get(c) || c).join(''), tight = s => s.replace(/[\s\-・.,/°]/g, ''), had = new Map();
const all = p => { if (!had.has(p)) had.set(p, tight(flat([p.name, p.brand, MAKES[p.brand] || '', p.eng, KINDS[p.kind]].join('|')))); return had.get(p); };
/* the vehicles of list that fit, those whose name begins with it first */
export function find(list, text) {
  const words = flat(text).split(/\s+/).map(tight).filter(Boolean); if (!words.length) return list; const first = p => tight(flat(p.name.slice(p.name.startsWith(p.brand) ? p.brand.length : 0))).startsWith(words[0]) ? 0 : 1;
  return list.filter(p => words.every(w => all(p).includes(w))).sort((a, b) => first(a) - first(b));
}
