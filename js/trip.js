// 一日遊：挑選附近景點與餐廳、排出順序（只負責計算，不處理畫面）
// getMinutes(from, to) 是兩站之間要幾分鐘：大眾運輸和開車不同，所以由 main.js 決定用哪一種
const MAX_STOPS = 5 // 一天最多幾站
const MAX_SAME_TYPE = 2 // 同一種類型最多排幾站
const NEAR_KM = 10 // 優先推薦的範圍（公里）
const MAX_KM = 15 // 附近景點不夠時，最遠找到這裡
const MIN_GAP_KM = 0.5 // 兩站太近通常是同一個地方，所以至少要相距 500 公尺
const FAR_ROAD_M = 1000 // 離道路超過 1 公里的景點，要提醒車子開不到
const RESTAURANT_KM = 3 // 餐廳最遠找到幾公里
const RESTAURANT_PAGE_SIZE = 3 // 一批列幾家餐廳

// 列出所有排法，數字是第幾個景點（從 0 開始），例如 [0, 1] 有 [0, 1] 和 [1, 0] 兩種
function getOrders(indexes) {
	if (indexes.length === 1) return [indexes]
	return indexes.flatMap((first) => getOrders(indexes.filter((i) => i !== first)).map((rest) => [first, ...rest]))
}

// 先算好 1～5 站的排法：STOP_ORDERS[3] 是 3 站的 6 種，5 站有 120 種
const STOP_ORDERS = Array.from({ length: MAX_STOPS + 1 }, (_, count) => (count === 0 ? [] : getOrders([...Array(count).keys()])))

// 可不可以主動推薦：不用搭船（noTrip）、不是墓園類（noPick）、沒有公告、有介紹、不用先預約，而且當天有開放、玩得完
function canRecommend(spot) {
	if (spot.noTrip || spot.noPick || spot.notice || !spot.description) return false
	return !spot.booking && !spot.today?.mayBeClosed && canFinish(spot)
}

// 能不能和目前的行程搭配：可以推薦、同類型不超過 2 站、一天只爬一次山，而且和每一站的距離不會太近
function canJoin(spot, stops) {
	if (!canRecommend(spot)) return false
	if (stops.filter((stop) => stop.type === spot.type).length >= MAX_SAME_TYPE) return false
	if (spot.hike && stops.some((stop) => stop.hike)) return false
	return stops.every((stop) => getDistance(stop, spot) >= MIN_GAP_KM)
}

// 照這個順序走，有幾站排得進時間表
function countFits(stops, getMinutes) {
	return getSchedule(stops, getMinutes).filter(({ problem }) => !problem).length
}

// 時間最合適的排法：先讓最多站排得進時間表，其次讓使用者選的景點（chosen）當第一站
// 夜市和夜景只能排最後、爬山只能排早上，所以會自動排到對的位置；分數一樣的排法會有好幾種
function getBestOrders(stops, chosen, getMinutes) {
	const plans = STOP_ORDERS[stops.length].map((order) => {
		const list = order.map((i) => stops[i])
		return { order, score: countFits(list, getMinutes) * 2 + (list[0] === chosen ? 1 : 0) }
	})
	const bestScore = Math.max(...plans.map(({ score }) => score))
	return plans.filter(({ score }) => score === bestScore).map(({ order }) => order)
}

// 還有沒有時間去這個景點：插進每個位置試試看，原本排得進去的站都不能受影響
// 原本就排不進去的（例如使用者選了當天公休的景點）不列入計算
function canFitTime(spot, stops, chosen, getMinutes) {
	const needed = countFits(stops, getMinutes) + 1
	// 使用者選的景點早上就能去，或一出門就能去時，固定當第一站，所以從它後面開始插；夜市等中午以後才開的，前面可以先排別的
	const { start } = getVisit(chosen, dayStart, 0, 1)
	const isFixed = stops[0] === chosen && (start < NOON || start === dayStart)
	return [...stops, spot].some((_, i) => {
		if (i === 0 && isFixed) return false
		return countFits([...stops.slice(0, i), spot, ...stops.slice(i)], getMinutes) === needed
	})
}

// 找出附近可以搭配的景點，並依推薦順序排好；有沒有時間去，之後再用 canFitTime 檢查
// km 是離「最遠的那一站」多遠：和每一站都近，才不會繞遠路
function getCandidates(stops, allSpots) {
	const types = stops.map((stop) => stop.type)
	return allSpots
		.map((spot) => ({ spot, km: Math.max(...stops.map((stop) => getDistance(stop, spot))) }))
		.filter(({ spot, km }) => km <= MAX_KM && canJoin(spot, stops))
		.sort((a, b) => {
			// 依序比較：避開天氣不建議的 → 10 公里內優先 → 還沒有的類型優先 → 精選優先 → 距離近的優先
			const aBad = isBadWeather(a.spot)
			const bBad = isBadWeather(b.spot)
			if (aBad !== bBad) return aBad ? 1 : -1
			const aFar = a.km > NEAR_KM
			const bFar = b.km > NEAR_KM
			if (aFar !== bFar) return aFar ? 1 : -1
			const aSame = types.includes(a.spot.type)
			const bSame = types.includes(b.spot.type)
			if (aSame !== bSame) return aSame ? 1 : -1
			if (a.spot.featured !== b.spot.featured) return a.spot.featured ? -1 : 1
			return a.km - b.km
		})
		.map(({ spot }) => spot)
}

// 排順序：從時間最合適的排法中，選總距離最短的
function sortStops(stops, chosen, getMinutes) {
	const getTotalKm = (list) => list.slice(1).reduce((sum, stop, i) => sum + getDistance(list[i], stop), 0)
	return getBestOrders(stops, chosen, getMinutes)
		.map((order) => order.map((i) => stops[i]))
		.reduce((best, list) => (getTotalKm(list) < getTotalKm(best) ? list : best))
}

// 下一個可以加的景點：最推薦，而且還有時間去；沒有時是 undefined
function findNextStop(stops, chosen, allSpots, getMinutes) {
	if (stops.some(isTooLong)) return undefined
	return getCandidates(stops, allSpots).find((spot) => canFitTime(spot, stops, chosen, getMinutes))
}

// 加一站：找不到可以加的就維持原樣
function addStop(stops, chosen, allSpots, getMinutes) {
	const next = findNextStop(stops, chosen, allSpots, getMinutes)
	return next ? sortStops([...stops, next], chosen, getMinutes) : stops
}

// 換一個：從推薦順序中的下一個開始找還有時間去的，找到最後再從頭開始；沒有可以換的就維持原樣
function swapStop(stops, index, chosen, allSpots, getMinutes) {
	const others = stops.filter((stop, i) => i !== index)
	const candidates = getCandidates(others, allSpots)
	const start = candidates.indexOf(stops[index]) + 1
	const next = [...candidates.slice(start), ...candidates.slice(0, start)].find((spot) => canFitTime(spot, others, chosen, getMinutes))
	return next ? sortStops([...others, next], chosen, getMinutes) : stops
}

// 排一日遊：從使用者選的景點開始，一站一站加，直到時間排滿或到上限
function planDayTrip(chosen, allSpots, getMinutes) {
	let stops = [chosen]
	while (stops.length < MAX_STOPS) {
		const next = findNextStop(stops, chosen, allSpots, getMinutes)
		// 已經有 2 站時，不會為了排滿一天，加入天氣不建議的景點；使用者仍可以自己按「加一站」
		if (!next || (stops.length >= 2 && isBadWeather(next))) break
		stops = sortStops([...stops, next], chosen, getMinutes)
	}
	return stops
}

// 可以抽籤的景點：只從可以推薦的挑（當天公休和玩不完的已經排除）
// 再避開夜市等只適合最後一站的，以及天氣不建議的；避開後一個都不剩時才放進來
function getDrawPool(list) {
	const pool = list.filter(canRecommend)
	const daytime = pool.filter((spot) => !isEvening(spot))
	const choices = daytime.length > 0 ? daytime : pool
	const suitable = choices.filter((spot) => !isBadWeather(spot))
	return suitable.length > 0 ? suitable : choices
}

// 開車的走法：從時間最合適的排法中，選總車程較短的；時間表也改用查到的車程，再加上停車的時間
function planDriving(stops, chosen, { durations, distances, roadDistances }) {
	const getMinutes = (from, to) => roundUp(durations[stops.indexOf(from)][stops.indexOf(to)] / 60 + PARKING_MINUTES)
	const orders = getBestOrders(stops, chosen, getMinutes)
	const plans = orders.map((order) => {
		const list = order.map((i) => stops[i])
		// 把順序拆成一段一段，例如 [0, 2, 1] 會變成 0→2 和 2→1
		const legs = order.slice(1).map((to, i) => {
			const from = order[i]
			// 秒換成分鐘，不到 1 分鐘算 1 分鐘
			const minutes = Math.max(1, Math.round(durations[from][to] / 60))
			return { minutes, km: distances[from][to] / 1000 }
		})
		return {
			stops: list,
			schedule: getSchedule(list, getMinutes),
			legs,
			totalMinutes: legs.reduce((sum, leg) => sum + leg.minutes, 0),
			farStops: stops.filter((stop, i) => roadDistances[i] > FAR_ROAD_M),
			isCompared: orders.length > 1, // 有比較過才能說「較省時」
		}
	})
	return plans.reduce((best, plan) => (plan.totalMinutes < best.totalMinutes ? plan : best))
}

// 找餐廳用的中心：時間表安排吃午餐的那一站，沒有安排時用第一站
// 剛爬完山的，附近通常沒有餐廳，所以改用下一站
function getLunchStop(stops, schedule) {
	const index = Math.max(0, schedule.findIndex(({ lunch }) => lunch))
	const next = stops[index + 1]
	return stops[index].hike && next && !isEvening(next) ? next : stops[index]
}

// 附近餐廳：有熱門標籤的優先，其次是距離近的
function getNearbyRestaurants(center, restaurants) {
	return restaurants
		.map((restaurant) => ({ ...restaurant, km: getDistance(center, restaurant) }))
		.filter(({ km }) => km <= RESTAURANT_KM)
		.sort((a, b) => {
			const aHot = a.tags.length > 0
			const bHot = b.tags.length > 0
			if (aHot !== bHot) return aHot ? -1 : 1
			return a.km - b.km
		})
}

// 把排好的一日遊變成要存檔的行程；景點只留下畫面和路線會用到的欄位
function createTrip(stops, date, mode) {
	return {
		id: String(Date.now()),
		date,
		mode,
		stops: stops.map(({ id, name, city, town, type, lat, lon }) => ({ id, name, city, town, type, lat, lon })),
		note: '',
		visited: false,
	}
}

// 是不是同一組景點：順序不同也算同一組
function isSameTrip(stopsA, stopsB) {
	const getKey = (stops) => stops.map((stop) => stop.id).sort().join()
	return getKey(stopsA) === getKey(stopsB)
}
