// 時間表：估計交通時間，推算每一站幾點到、玩到幾點（只負責計算，不處理畫面）
const DAY_START = toMinutes('09:00') // 第一站從 9 點開始
const DAY_END = toMinutes('17:30') // 白天的景點要在這之前玩完，夜市和夜景從這時候開始
const HIKE_START = toMinutes('11:00') // 爬山最晚這時候出發
const HIKE_END = toMinutes('15:00') // 爬山最晚這時候下山
const NOON = toMinutes('12:00')
const LUNCH_START = toMinutes('11:00') // 這個時間以後玩完的第一站，接著吃午餐
const LUNCH_LATEST = toMinutes('13:30') // 會玩到這個時間以後的，先吃午餐再進去，才不會太晚吃
const LUNCH_MINUTES = 60
const LONG_STAY = 240 // 停留 4 小時以上的，午餐在裡面吃，不另外留時間
const MAX_WAIT = 30 // 還沒開門時，最多等 30 分鐘
const WALK_KM = 1 // 直線 1 公里內用走的
const PARKING_MINUTES = 10 // 開車到每一站，停車和走路的時間
const GO_OUT_MINUTES = 60 // 今天出發的，從現在起留 1 小時準備和出門
let dayStart = DAY_START // 第一站幾點開始，換日期和排行程時由 setDayStart 更新

// 兩個景點的直線距離（公里）：地球是圓的，所以用 Haversine 公式計算
function getDistance(a, b) {
	const toRad = (degree) => (degree * Math.PI) / 180
	const dLat = toRad(b.lat - a.lat)
	const dLon = toRad(b.lon - a.lon)
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2
	return 2 * 6371 * Math.asin(Math.sqrt(h))
}

// 時間表都用 5 分鐘為單位，例如 22 → 25
function roundUp(minutes) {
	return Math.ceil(minutes / 5) * 5
}

// 依選擇的日期決定第一站幾點開始：平常是 9 點；選今天時從現在的時間開始排，才不會排到已經過去的時間
function setDayStart(date) {
	const isToday = date === getDateText(0)
	dayStart = isToday ? Math.max(DAY_START, roundUp(getNowMinutes() + GO_OUT_MINUTES)) : DAY_START
}

// 依直線距離估計交通時間（分鐘）：大眾運輸包含走路和等車，開車包含停車
function estimateTransit(from, to) {
	const km = getDistance(from, to)
	return roundUp(km <= WALK_KM ? km * 17 : 15 + km * 3.5)
}

function estimateDriving(from, to) {
	const km = getDistance(from, to)
	return roundUp(km <= WALK_KM ? km * 17 : PARKING_MINUTES + 2 + km * 2)
}

// 每種交通方式用哪一個估計方法，代號和 main.js 的 getTravelMode() 相同
const ESTIMATES = { transit: estimateTransit, driving: estimateDriving }

// 在 arrival 抵達時，幾點可以開始玩、玩到幾點；index 是第幾站（從 0 開始），count 是全部有幾站
// problem 是排不進去的原因：closed 公休、hours 開放時間不合、order 順序不對、hike 爬山太晚、late 玩不完，沒問題時是空字串
function getVisit(stop, arrival, index, count) {
	const evening = isEvening(stop)
	const earliest = evening ? Math.max(arrival, DAY_END) : arrival
	// 沒有開放時間資料的，當作整天都開
	const periods = stop.today?.text ? stop.today.periods : [{ start: 0, end: Infinity }]
	const visit = periods
		.map((period) => {
			const start = Math.max(earliest, period.start)
			// 開放時間比建議停留的還短時，待到關門就好
			return { start, end: start + Math.min(stop.stay, period.end - period.start), closeAt: period.end }
		})
		.find(({ end, closeAt }) => end <= closeAt)
	const { start, end } = visit || { start: earliest, end: earliest + stop.stay }
	const wait = evening ? 0 : start - arrival

	let problem = ''
	if (isClosedToday(stop)) problem = 'closed'
	else if (!visit || (index > 0 && wait > MAX_WAIT)) problem = 'hours'
	else if (evening) problem = index === count - 1 ? '' : 'order'
	else if (stop.hike && (index > 1 || start > HIKE_START || end > HIKE_END)) problem = 'hike'
	else if (end > DAY_END) problem = 'late'
	return { start, end, wait, problem }
}

// 在這一站怎麼吃午餐：before 先吃再進去、inside 在裡面吃、after 玩完接著吃，空字串是到下一站再吃
// previous 和 next 是前後兩站，沒有時是 undefined
function getLunch(stop, arrival, end, previous, next) {
	// 玩 4 小時以上的在裡面吃；爬山會走到太晚的，帶午餐上山
	if (stop.stay >= LONG_STAY || (stop.hike && end > LUNCH_LATEST)) return 'inside'
	// 11 點以後才到，而且剛爬完山或會玩到太晚的，先吃再進去
	if (arrival >= LUNCH_START && (previous?.hike || end > LUNCH_LATEST)) return 'before'
	// 山上通常沒有餐廳，所以下山後到下一站再吃
	if (stop.hike && next && !isEvening(next)) return ''
	return 'after'
}

// 依順序推算一天的時間；getMinutes(from, to) 是兩站之間的交通時間
// 每一站除了 getVisit 的結果，還有 travel（從上一站過來幾分鐘）、lunch（在這一站怎麼吃午餐）和 lunchAt（幾點吃）
function getSchedule(stops, getMinutes) {
	let time = dayStart
	let hadLunch = false
	return stops.map((stop, index) => {
		const travel = index === 0 ? 0 : getMinutes(stops[index - 1], stop)
		const arrival = time + travel
		let visit = getVisit(stop, arrival, index, stops.length)
		// 第一站中午以後才開的，先吃過午餐再出發；今天下午才出門的，也當作吃過了
		if (index === 0 && ((visit.wait > 0 && visit.start >= NOON) || visit.start >= LUNCH_LATEST)) hadLunch = true

		let lunch = ''
		if (!hadLunch && !isEvening(stop) && visit.end >= LUNCH_START) {
			lunch = getLunch(stop, arrival, visit.end, stops[index - 1], stops[index + 1])
			hadLunch = lunch !== ''
		}
		if (lunch === 'before') visit = getVisit(stop, arrival + LUNCH_MINUTES, index, stops.length)
		time = visit.end + (lunch === 'after' ? LUNCH_MINUTES : 0)
		return { ...visit, travel, lunch, lunchAt: lunch === 'before' ? arrival : visit.end }
	})
}

// 只去這一個景點時，當天玩不玩得完：公休、今天剩下的時間不夠，或爬山要走到下午 3 點以後的都不行
// 只有一站，沒有下一段交通，所以 getSchedule 不用給 getMinutes
function canFinish(spot) {
	return getSchedule([spot])[0].problem === ''
}

// 光這一站就玩不完的，例如要走兩天的大霸尖山，或今天剩下的時間不夠：不再加其他站
// hours 也要算：下午才出門，還沒玩完就關門了；不擋的話，後面會接著排夜景，排到半夜
function isTooLong(spot) {
	const { problem } = getSchedule([spot])[0]
	return problem === 'hike' || problem === 'late' || problem === 'hours'
}
