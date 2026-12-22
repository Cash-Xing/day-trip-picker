// 把觀光署的 RestaurantList.json 整理成網站用的 data/restaurants.json
// 用法（需要 Node.js，網站本身不會用到這支程式）：
//   node tools/build-restaurants.js <RestaurantList.json 的路徑>
//   最後加上 --show 可以列出哪些店被合併
// 原始檔下載：https://data.gov.tw/dataset/7779
const fs = require('fs')
const path = require('path')

const CITIES = ['臺北市', '新北市', '基隆市', '宜蘭縣', '桃園市', '新竹市', '新竹縣', '苗栗縣', '臺中市', '彰化縣', '南投縣']

// 官方資料混了伴手禮、工廠、飲料店等，不適合當一餐。店名符合 NOT_MEAL 就排除，但同時符合 MEAL 的留下
const NOT_MEAL = /食品|公司|工廠|酒廠|酒莊|農會|合作社|產銷|禮盒|餅|糕|麻糬|名產|特產|伴手禮|蜂蜜|蜜蜂|茶|青草|豆花|豆干|冰|咖啡|珈琲|caf|coffee|bakery|夜市|市場|百貨|購物|名品城|好食城|館前|博物館|藝術館|文化館|故事館|文創|園區|體驗|烏魚子|肉鬆|肉乾|花生|醬|醋|堅果|軟糖|香腸|烘焙|烘培|麵包|乳酪|拿破崙|寶泉|宝泉|彼內朵|巧克力|甜|飲料|農場|牧場|柿|菇類|香菇|山產行|直銷|商店|商行|雜貨|有機專賣|單車|租車|槳|驛站|碼頭|漁港|窯|製造所|大補蛋|高爾夫|婚宴|晶宴|自行車|民宿|商場|商圈|漁市|mall|mart|溫泉|俱樂部|樂園|文化村|果園|協會|studio|肉脯|肉品行|糖仔店|星巴克|專櫃|社區|農業區|紙箱王|烘坊|米點坊/i
const MEAL = /餐|麵(?!包)|飯|食堂|小吃|飲食|料理|鍋|牛排|壽司|燒肉|燒烤|鵝|鴨肉|雞肉|土雞|海鮮|活魚|客家菜|客家美食|私房菜|小館|菜館|水餃|餃子|湯包|包子|肉包|肉粽|肉圓|米糕|炊粉|米粉湯|粄條|羊肉|牛肉|廚房|素食|蔬食|粥|羹|焿|扁食|蚵仔煎|滷味|豬腳|港式|披薩|pizza|家常菜|米干|米線|定食|鐵板燒|燒酒雞|薑母|排骨|串燒|居酒屋|小籠包|酸菜魚|臭豆腐/i
// 規則判斷不了的，看過介紹後直接列出店名排除
const EXCLUDE = [
	// 店名看不出來的飯店、民宿
	'和逸飯店(桃園館)', '日月潭教師會館桃李緣餐廳', '孟宗山莊中餐廳', '議蘆會館', '兩腳詩集･文教會館', '湖畔花時間', '山林雅境',
	// 宴會廳、球場
	'芃華國際餐飲文化會館', 'Amour（阿沐）會館', '花樣千禧海鮮婚宴會館', '食觀天下婚宴會館', '台豐高爾夫俱樂部', '揚昇高爾夫鄉村俱樂部',
	// 甜點、糕餅、咖啡、茶
	'元首館', '菩元珍', '老雪花齋', '食點心', '國宴鹹蛋糕(巧味珍肉包)', '東里家風', '峨眉野山田工坊', '莫內的花園', '憬初尋', '雙峰草堂', '松柏閣', '關西仙草巷',
	'阿振麵茶', '苑裡好咖', '石山丘的三十光陰', '瑞士鄉村農莊', '穀街 good job', '鼎泰興水蒸蛋糕懷古餐廳', '外木山汫水澳服務餐車-芋圓王', '大嬸婆黑糖發粄', '阿輝伯碳烤番薯', '不染 Cocktail Bar',
	// 食材、伴手禮、雜貨
	'國興獸肉店', '錦興豆腐店', '豆之味豆腐坊', '原豆粹食豆坊', '阿財米食', '大城黑糖饅頭', '五柳莊', '桂花品', '心干寶貝', '松田園蔬果鋪', '重成商號', '田中芳園', '劉還月草堂於晴小農作', '阿媽牌生鐵鍋', 'SAHA料理中央廚房(馺哈有限公司)', '菇菇部屋', '綠野鮮藍帶無花果', '阿麵製麵廠有限公司', '台灣小吃刺繡美食襪四入禮盒組Taiwan Flavor Socks Gift Box (宥森企業有限公司)',
]
// 飯店和度假村（包含裡面的餐廳）通常比較貴，也不一定只賣餐，所以排除
const HOTEL = /大飯店|酒店|渡假(村|飯店|別墅|館|會館)|溫泉飯店/
const NOT_HOTEL = ['延平大飯店'] // 店名像飯店，其實賣平價小吃
// 官方分類只有甜點、飲料、伴手禮、其他的也排除
const NOT_MEAL_CLASSES = [101, 102, 103, 115, 116, 254]
// 店名或介紹寫明停業、整修的也排除
const CLOSED = /暫停營業|停止營業|停業|歇業|店休中|整修中/

// 熱門標籤：官方資料沒有評分，所以用介紹裡的字判斷，並在畫面上寫出原因
const TAGS = {
	得獎推薦: /米其林|必比登|500 ?[盤碗]|五百[盤碗]|(?<!熱銷|銷售)冠軍|金牌(好店|餐廳)|得獎|獲獎|榮獲|票選/,
	老字號: /老字號(?!米廠)|老店|第[三四五六七八]代|[三四五六七八]代(傳承|相傳|經營|老)|傳承.{0,3}[三四五六七八]代/,
	排隊人氣: /排隊|大排長龍|座無虛席|高朋滿座|門庭若市|絡繹不絕|人氣(小吃|美食|店|餐館|餐飲|客家|滷肉飯|意麵|不墜|超旺)|超人氣(麵|蒸)|人氣的(店|宴客|知名|指標)/,
}

// 餐廳類型：官方分類太粗（大多只寫中式），所以由上往下比對店名，再看介紹；都判斷不出來就留空
const TYPES = {
	素食: /素食|蔬食|素菜|全素|純素/,
	火鍋: /火鍋|涮涮|鴛鴦|鍋物|鍋品|石頭鍋|麻辣鍋|臭臭鍋|酸菜白肉|壽喜燒|羊肉爐|薑母鴨|燒酒雞/,
	客家菜: /客家(?!文化|花|話|人|音樂|藍染|委員|事務|古厝|建築|精神)|客庄/, // 「客家花布」「客家文化館」不算
	原住民風味: /邵族(風味|料理|烤|小米|原住民|石頭)|原住民(料理|美食)|部落(美食|廚房)/,
	滇緬料理: /滇緬|雲南|雲泰|米干|米線|緬甸/,
	異國料理: /韓式|韓食|泰式|泰國|越南|越式|印度|巴基斯坦|巴西|南洋|墨西哥/,
	鐵板燒: /鐵板燒/,
	日式料理: /日式(?!氛圍|庭|建築|風格|裝潢|刨冰)|日本料理|壽司|定食|居酒屋|拉麵|丼|懷石|串燒|串酒場|鮨/,
	燒烤: /燒肉|燒烤|炭烤|碳烤|烤肉|bbq/i,
	港式料理: /港式|飲茶|廣東粥|燒臘/,
	西式料理: /西式|義式|義大利|法式|披薩|pizza|牛排|排餐|漢堡|burger|歐陸|歐式(?!風格|庭|木屋|建築)|美式|早午餐|brunch|餐酒館|燉飯/i,
	海鮮: /海鮮|海產|活魚|活蝦|鮮魚/,
	雞鴨鵝肉: /鵝[肉莊城家]|土鵝|鴨肉|烤鴨|雞肉|土雞(?!蛋)|燜雞|薑母雞|[甕桶][仔缸]?雞/,
	牛羊料理: /羊肉|全羊|全牛|牛家莊|牛肉城|牛肚大王/,
	麵食: /麵(?!包|粉|茶|線|糰|團|皮)|餃|粄條|米粉|湯包|小[籠龍]包|包子|肉包/,
	小吃: /小吃|肉圓|粽|滷味|臭豆腐|羹|焿|粥|肉飯|雞排|蚵仔煎|米糕|扁食|豬腳|碗粿|飯糰/,
	中式合菜: /[台臺]菜|[台臺]灣料理|合菜|熱炒|辦桌|家常菜|中式料理|川菜|湘菜|江浙/,
}
// 店名直接寫出賣什麼的小吃；介紹裡提到這些字，常常只是其中一道菜，所以只比對店名
const SNACK_NAME = /排骨|便當|腳庫|肉燥|菜飯|香飯|湯圓|菜包|米苔目|鼎邊|蚵|粿|魚丸|丸子|粉丸|炸雞|鹽酥雞|大腸|煎包|麵線|早餐|早點|豆漿|油條/

// 介紹裡可能提到好幾種，就選提到最多次的；次數一樣時選上面先列的
function getFoodType(name, text) {
	const names = Object.keys(TYPES)
	const byName = names.find((type) => TYPES[type].test(name))
	if (byName) return byName
	if (SNACK_NAME.test(name)) return '小吃'
	const count = (type) => (text.match(new RegExp(TYPES[type].source, 'gi')) || []).length
	const best = names.reduce((a, b) => (count(b) > count(a) ? b : a))
	return count(best) > 0 ? best : ''
}

// 從官方介紹節錄一句，約兩行：優先用「推薦菜色」，其次是提到招牌菜的句子，都沒有就用第一句
const INTRO_MAX = 32
const NOT_INTRO = /資料來源|文字取自|圖文|周邊推薦|電話|地址|營業|wifi|停車|交流道|https?:|認證|好客之都|金牌好店|消費|[\d,]+ ?元|\$|^[*（(]|^(另外|此外|而|但|其)/i
function getIntro(name, text) {
	const clean = text
		.replace(/[（(【][^）)】]*(來源|取自|提供|摘自)[^）)】]*[）)】]/g, '')
		.replace(/#城編|#/g, '')
		.replace(/推薦(菜色|菜|餐點)?[：:]/g, '\n推薦菜色：')
	const sentences = clean
		.split(/(?<=[。！!？?])|[\r\n]+/)
		.map((part) => part.replace(/\s+/g, ' ').trim())
		.filter((part) => part.length >= 6 && part !== name && !NOT_INTRO.test(part))
	const intro = sentences.find((part) => part.startsWith('推薦菜色：'))
		|| sentences.find((part) => /招牌|推薦|必點|必吃|拿手|人氣|主打|聞名/.test(part))
		|| sentences[0]
		|| ''
	if (intro.length <= INTRO_MAX) return intro
	const cut = intro.slice(0, INTRO_MAX)
	const end = Math.max(cut.lastIndexOf('，'), cut.lastIndexOf('、'))
	const short = end >= 14 ? cut.slice(0, end) : cut.slice(0, INTRO_MAX - 1)
	// 截斷後如果只剩上引號，就從引號前面截斷
	const quote = short.lastIndexOf('「')
	return (quote > short.lastIndexOf('」') && quote >= 8 ? short.slice(0, quote).replace(/[，、]$/, '') : short) + '…'
}

// 不採用的照片網址（寫其中一段就好）：超過 2 MB 的原圖，以及兩家店共用同一張、分不出是誰的（2026-12-23 檢查）
const BAD_PHOTOS = [
	'2023041315485886411', '2021081615292744688', '2013061916531077004', '2013061917075858651', '2013061916582016100', '2013061916512887022',
	'id=9985&', 'id=9988&',
]

// 取官方的第一張照片，不能用時留空，網站會改顯示餐具圖示
function getPhoto(item) {
	const url = item.Images?.[0]?.URL || ''
	if (!url.startsWith('https://') || BAD_PHOTOS.some((part) => url.includes(part))) return ''
	return url.replace('&w=1000', '&w=300') // 客委會網站可以指定寬度，縮圖用小張的就好
}

// 「星期一: 10:00 – 21:00星期二: …」整理成「週一、二 10:00–21:00；週三 休息」
function tidyHours(text) {
	const clean = text.replace(/https?:\S+/g, '').replace(/\s+/g, ' ').trim()
	const days = [...clean.matchAll(/星期([一二三四五六日])[:：]\s*(.*?)(?=星期[一二三四五六日][:：]|$)/g)]
	if (days.length === 7) {
		const groups = new Map()
		for (const [, day, time] of days) {
			const key = time.replace(/\s*[–-]\s*/g, '–').replace(/,\s*/g, '、').trim()
			groups.set(key, [...(groups.get(key) || []), day])
		}
		if (groups.size === 1) return `每天 ${[...groups.keys()][0]}`
		return [...groups].map(([time, list]) => `週${list.join('、')} ${time}`).join('；')
	}
	return clean.length > 60 ? clean.slice(0, 58) + '…' : clean
}

// 地址去掉重複的郵遞區號、縣市和鄉鎮
function tidyAddress({ City, Town, StreetAddress }) {
	const street = (StreetAddress || '').replace(/\s/g, '').replace(/^\d{3,6}/, '').replace(/台/g, '臺')
	return `${City}${Town}${street.replace(City, '').replace(Town, '')}`
}

// 同一家店常被不同單位各登錄一次，店名寫法和座標也不太一樣，符合其中一項就當作同一家：
// 1. 2 公里內，其中一個店名是另一個的開頭，例如「耕野月眉」和「耕野月眉餐廳」
// 2. 500 公尺內，店名前 4 個字相同，例如「欣桂竹園藝術餐廳」和「欣桂竹園生活藝術餐廳」
// 3. 地址相同，店名前 2 個字相同
const SHARED_NAME = /市場|夜市|粄條|肉圓/ // 不同店家也常用同樣的開頭，不適用第 2 項
function isSameShop(a, b) {
	const gap = Math.hypot(a.lat - b.lat, a.lon - b.lon) // 緯度相差 0.01 大約是 1 公里
	const [nameA, nameB] = [a, b].map((r) => r.name.replace(/\s/g, ''))
	if (gap < 0.02 && (nameA.startsWith(nameB) || nameB.startsWith(nameA))) return true
	if (gap < 0.005 && nameA.slice(0, 4) === nameB.slice(0, 4) && !SHARED_NAME.test(nameA)) return true
	return a.address === b.address && nameA.slice(0, 2) === nameB.slice(0, 2)
}

const raw = JSON.parse(fs.readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''))
const source = Array.isArray(raw) ? raw : Object.values(raw).find(Array.isArray)
const restaurants = []
const skipped = { region: 0, closed: 0, hotel: 0, notMeal: 0, duplicate: 0 }

// 較新的資料先處理，重複時就會留下較新的那一筆
source.sort((a, b) => String(b.UpdateTime).localeCompare(String(a.UpdateTime)))

for (const item of source) {
	const name = item.RestaurantName.trim()
	if (!CITIES.includes(item.PostalAddress?.City)) { skipped.region++; continue }
	if (item.ServiceStatus !== 1 || CLOSED.test(name + (item.Description || ''))) { skipped.closed++; continue }

	if (HOTEL.test(name) && !NOT_HOTEL.includes(name)) { skipped.hotel++; continue }

	const classes = item.CuisineClasses || []
	const isOnlySnack = classes.length > 0 && classes.every((code) => NOT_MEAL_CLASSES.includes(code))
	if (EXCLUDE.includes(name) || (!MEAL.test(name) && (NOT_MEAL.test(name) || isOnlySnack))) { skipped.notMeal++; continue }

	const text = item.Description || ''
	const restaurant = {
		name,
		type: getFoodType(name, text),
		intro: getIntro(name, text),
		address: tidyAddress(item.PostalAddress),
		hours: tidyHours(item.ServiceTimeInfo || ''),
		tags: Object.keys(TAGS).filter((tag) => TAGS[tag].test(text)),
		lat: Number(item.PositionLat.toFixed(5)),
		lon: Number(item.PositionLon.toFixed(5)),
		image: getPhoto(item),
	}
	// 重複的店合併成一筆：留較新的資料，再補上缺少的部分
	const same = restaurants.find((r) => isSameShop(r, restaurant))
	if (same) {
		if (process.argv.includes('--show')) console.log(`合併：${same.name} ← ${name}`)
		same.tags = Object.keys(TAGS).filter((tag) => same.tags.includes(tag) || restaurant.tags.includes(tag))
		for (const key of ['type', 'intro', 'hours', 'image']) same[key] = same[key] || restaurant[key]
		skipped.duplicate++
		continue
	}
	restaurants.push(restaurant)
}

const out = path.join(__dirname, '..', 'data', 'restaurants.json')
fs.writeFileSync(out, '[\n' + restaurants.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n')
console.log(`完成：${restaurants.length} 家，有熱門標籤 ${restaurants.filter((r) => r.tags.length > 0).length} 家，略過`, skipped)
