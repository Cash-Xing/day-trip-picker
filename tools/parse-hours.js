// 把官方的開放時間文字，整理成一週 7 天的開放時段
// 回傳 7 個字串，順序是週日到週六（和 JavaScript 的 getDay() 相同），例如 '09:00-17:00'；'' 代表公休，null 代表沒寫
// 看不懂或寫得太複雜時回傳 null，不猜測，網站會直接顯示官方原文
const DAY = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 }
const WEEKDAYS = [1, 2, 3, 4, 5]
const WEEKEND = [0, 6]
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6]
const ALL_DAY_OPEN = '00:00-24:00'

// 統一寫法：全形轉半形、各種連接符號換成 -、時間都變成 HH:MM
function normalize(text) {
	const pad = (h, m = '00') => `${String(h).padStart(2, '0')}:${m}`
	return text
		.replace(/&nbsp;?/g, ' ')
		.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
		.replace(/[：﹕]/g, ':')
		.replace(/（/g, '(').replace(/）/g, ')').replace(/，/g, ',').replace(/；/g, ';')
		.replace(/\s+/g, '')
		.replace(/星期|禮拜|周/g, '週')
		.replace(/[～~–—－−]|至|到/g, '-')
		.replace(/(\d{1,2})時(\d{2})分/g, '$1:$2')
		.replace(/(上午|早上|下午|晚上)([一二三四五六七八九十]{1,2})[時點]/g, (_, part, h) => `${part}${'零一二三四五六七八九十'.indexOf(h)}:00`)
		.replace(/(\d{1,2})[點時](?!間)/g, '$1:00')
		.replace(/(?<![\d:-])([01]\d|2[0-3])([0-5]\d)-([01]\d|2[0-3])([0-5]\d)(?![\d:-])/g, '$1:$2-$3:$4') // 0900-1700
		.replace(/(\d{1,2}:\d{2})-(\d{1,2})(?=,)/g, '$1-$2:00')
		// 12 小時制換成 24 小時制；「下午1:00-5:00」的 5:00 也是下午
		.replace(/(下午|晚上)(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})/g, (all, part, h1, m1, h2, m2) => (+h1 < 12 && +h2 < 12 ? `${pad(+h1 + 12, m1)}-${pad(+h2 + 12, m2)}` : all))
		.replace(/(下午|晚上|PM)(\d{1,2}):(\d{2})/gi, (_, part, h, m) => pad(h < 12 ? +h + 12 : h, m))
		.replace(/(\d{1,2}):(\d{2})PM/gi, (_, h, m) => pad(h < 12 ? +h + 12 : h, m))
		.replace(/(上午|早上|AM)(\d)/gi, '$2')
		.replace(/(\d{1,2}:\d{2})AM/gi, '$1')
		.replace(/(?<!\d)(\d):(\d{2})/g, '0$1:$2')
}

// 刪掉和「哪天開、幾點開」無關的說明，免得裡面的時間被誤認
function removeNoise(text) {
	return text
		.replace(/僅於「[^」]*」[^,。]*/g, '')
		.replace(/假日與特殊活動[^。]*/g, '')
		.replace(/農曆除夕亦休園|週.有「[^」]*」時[^。]*/g, '')
		.replace(/(夏令|冬令)\(每年/g, '$1(')
		.replace(/農曆初一、十五:?\d{2}:\d{2}-\d{2}:\d{2}/g, '')
		.replace(/中午休息[^\d]*\d{2}:\d{2}-\d{2}:\d{2}|\d{2}:\d{2}-\d{2}:\d{2}(為)?(午休|休息)/g, '')
		// 括號裡沒有寫星期或時間的補充說明，例如「(國定假日休館)」「(除夕除外)」
		.replace(/\([^()]*\)/g, (note) => (/週|平日|\d|[一二三四五六日]、/.test(note) || /^\((平日|假日|[^()]*例假日)\)$/.test(note) ? note : ''))
		.replace(/\([^()]*(售票|入館|入園|入場|預約|洽詢|聯絡|清場|末班)[^()]*\)/g, '')
		.replace(/(平日|假日)?(最後|最晚|截止)(入館|入園|入場|售票|進入)?[^\d]{0,8}\d{2}:\d{2}(分|止)?/g, '')
		.replace(/\d{2}:\d{2}(後|前)?(分)?(停止|截止)(售票|入館|入園|入場)[^,。;)]*/g, '')
		.replace(/售票(時間)?(-|:)*\d{2}:\d{2}/g, '')
		.replace(/(逢|遇|如遇|若遇)[^,。;)]*/g, '')
		.replace(/(夜間)?(點燈|開燈)時間:?(每日)?\d{2}:\d{2}-\d{2}:\d{2}/g, '')
		// 「全年無休」「皆無休館」不是公休；「其他休館日另行公告」沒有說是哪天
		.replace(/(全年|皆|目前)*無(公休|休館|休)日?|不休館/g, '')
		.replace(/[^,。;()※]*(休館日|休息日|休館資訊)[^,。;()※]*公告[^,。;()※]*/g, '')
		// 國定假日和節日每年不同天，這裡只處理每週固定的開放時間
		.replace(/國定例假日|國定連續假日|例國定假日|國定假日|民俗節日|選舉日|除夕|春節|清明節|端午節|中秋節|大年初一|初一/g, '')
		.replace(/例假日/g, '假日')
}

// 「二-五」「一、三、五」「六日」→ [2, 3, 4, 5]
function parseDays(text) {
	const days = []
	for (const part of text.replace(/[每週]/g, '').split(/[、及和]/)) {
		const range = part.match(/^([一二三四五六日天])-([一二三四五六日天])$/)
		if (range) {
			for (let d = DAY[range[1]], i = 0; i < 7; i++, d = (d + 1) % 7) {
				days.push(d)
				if (d === DAY[range[2]]) break
			}
		} else {
			days.push(...[...part].map((c) => DAY[c]).filter((d) => d !== undefined))
		}
	}
	return days
}

// 「平日預約」「週二-週五:採預約參觀」這種只接受預約的日子，也當作一般人不能直接去
const TOKEN = new RegExp(
	[
		'(?<days>每?週[一二三四五六日天](?:(?:-|、|及|和)?(?:每?週)?[一二三四五六日天])*|[一二三四五六日](?:、[一二三四五六日])+)',
		'(?<group>平假日|平日|假日|每日|每天)',
		'(?<range>\\d{2}:\\d{2}-\\d{2}:\\d{2})',
		'(?<closed>公休|休館|休園|休假|休息|店休|休業|固定休|未營業|不開放|不對外開放|(?<=[一二三四五六日])休|(?<=[一二三四五六日]:?(?:採|請)?(?:事先)?)預約)',
	].join('|'),
	'g',
)

function parseHours(source) {
	let text = removeNoise(normalize(source))
	if (/花期|花季|每年|船班|班次|潮汐|場次|表演|梯次|第一個|雙週|部分|外園區|僅開放/.test(text)) return null
	const hasSeason = /\d月|夏令|冬令|夏季|暑假|寒假/.test(text)
	// 「公園:… 展示館:…」「1.… 2.…」這種一次寫好幾個地方的，不處理
	if (/(^|\D)2\.\D|】.*【|餐廳|餐館|DIY時間|導覽時間|東門/.test(text)) return null

	const tokens = [...text.matchAll(TOKEN)].map(({ groups }) => {
		if (groups.days) return { kind: 'days', days: parseDays(groups.days) }
		if (groups.group) return { kind: 'days', isGroup: true, days: { 平日: WEEKDAYS, 假日: WEEKEND }[groups.group] || ALL_DAYS }
		if (groups.range) return { kind: 'range', range: groups.range }
		return { kind: 'closed' }
	})
	// 「08:30-17:00(週二-週日)」時間寫在前面，就倒過來看
	if (tokens[0]?.kind === 'range' && tokens.at(-1).kind === 'days') tokens.reverse()
	const ranges = tokens.filter((t) => t.kind === 'range')
	const isAllDay = /24小時|全天|整天|全日開放|無時間限制|開放式空間/.test(text)
	if (ranges.length === 0 && isAllDay) return ALL_DAYS.map(() => ALL_DAY_OPEN)

	const open = ALL_DAYS.map(() => [])
	const closed = new Set()
	let current = null // 目前這段時間屬於哪幾天
	let hasRange = false // current 後面是不是已經接過時間
	const onlyWeekdayWritten = text.includes('平日') && !/假日|週/.test(text)

	tokens.forEach((token, i) => {
		const next = tokens[i + 1]
		if (token.kind === 'days') {
			if (next?.kind === 'closed') {
				token.days.forEach((d) => closed.add(d))
				tokens[i + 1] = { kind: 'done' }
				return
			}
			// 「休館時間:週一」：前面剛說休館，後面這幾天沒有接時間
			if (tokens[i - 1]?.kind === 'closed' && next?.kind !== 'range') {
				token.days.forEach((d) => closed.add(d))
				return
			}
			// 「平日 週一、二、五」：後面的寫法更精確，用後面的；「週二-週日、假日 9:00」則合併
			const isSameKind = Boolean(current?.isGroup) === Boolean(token.isGroup)
			current = current && !hasRange && isSameKind ? { ...token, days: [...current.days, ...token.days] } : token
			hasRange = false
		} else if (token.kind === 'range') {
			hasRange = true
			const days = current ? current.days : ALL_DAYS
			days.forEach((d) => open[d].push(token.range))
		}
	})
	if (ranges.length === 0 && closed.size === 0) return null

	// 有寫星期和時間時，沒寫到的那天就是公休；只寫「平日」時，假日有沒有開並不清楚
	return ALL_DAYS.map((d) => {
		if (closed.has(d)) return ''
		if (open[d].length === 0) return ranges.length > 0 && current && !onlyWeekdayWritten ? '' : null
		return hasSeason ? getCommonRange(open[d]) : mergeRanges(open[d])
	})
}

const toMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

// 夏季和冬季時間不同時，取兩者都有開的時段
function getCommonRange(ranges) {
	const starts = ranges.map((r) => r.slice(0, 5)).sort()
	const ends = ranges.map((r) => r.slice(6)).sort()
	return `${starts.at(-1)}-${ends[0]}`
}

// 同一天有好幾段，例如中午休息：依時間排好；互相重疊時取最長的
function mergeRanges(ranges) {
	if (ranges.length === 0) return ''
	const list = [...new Set(ranges)].sort()
	const isOverlap = list.some((r, i) => i > 0 && toMinutes(r.slice(0, 5)) < toMinutes(list[i - 1].slice(6)))
	if (!isOverlap) return list.join('、')
	const ends = list.map((r) => r.slice(6)).sort()
	return `${list[0].slice(0, 5)}-${ends.at(-1)}`
}

// 目前不開放，或要先預約才能進去的，都不適合主動推薦
function isClosedNow(text) {
	// 「每月第一個星期三為保養停機日，當天暫停開放」只有那一天不開，不算目前不開放
	const clean = text.replace(/\s/g, '').replace(/每月.*?當天暫停開放/g, '')
	return /起整修|暫停(時停止)?開放|暫時停止開放|暫不(對外)?開放|(?<!均|週一|\))不對外開放|(?<!\d日起?)未開放|不提供進入|休館不開放/.test(clean)
}

function needsBooking(text) {
	const clean = text.replace(/\s/g, '').replace(/[^,，。；;(（※]*(導覽|團體|參訪|散客預約用餐|晚上|DIY)[^,，。；;)）※]*/g, '').replace(/建議[^,，。；;)）]*|免預約|不需預約|平日[^,，。；;]*預約|其他時間請預約/g, '')
	return /預約|僅供教育/.test(clean)
}

// 官方另一份整理好的時間表（AttractionServiceTimeList.json）：有些是錯的，所以沒有文字說明時才使用
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function parseTimeTable(times) {
	const list = times
		.filter((time) => time.StartTime && time.EndTime)
		.map((time) => ({ days: time.ServiceDays || [], range: `${time.StartTime.slice(0, 5)}-${time.EndTime.slice(0, 5)}`.replace('00:00-23:59', ALL_DAY_OPEN) }))
	if (list.length === 0 || list.some(({ range }) => range === '01:00-12:59')) return null // 官方填錯的時間
	return DAY_NAMES.map((name) => mergeRanges(list.filter(({ days, range }) => days.includes(name) && range !== '00:00-00:00').map(({ range }) => range)))
}

module.exports = { parseHours, parseTimeTable, isClosedNow, needsBooking }
