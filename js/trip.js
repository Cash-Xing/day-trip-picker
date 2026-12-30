// 一日遊：計算距離、挑選附近景點與餐廳、排出順序（只負責計算，不處理畫面）
const MAX_STOPS = 5 // 一天最多幾站
const MAX_SAME_TYPE = 2 // 同一種類型最多排幾站
const NEAR_KM = 10 // 優先推薦的範圍（公里）
const MAX_KM = 15 // 附近景點不夠時，最遠找到這裡
const MIN_GAP_KM = 0.5 // 兩站太近通常是同一個地方，所以至少要相距 500 公尺
const FAR_ROAD_M = 1000 // 離道路超過 1 公里的景點，要提醒車子開不到
const RESTAURANT_KM = 3 // 餐廳最遠找到幾公里
const RESTAURANT_PAGE_SIZE = 3 // 一批列幾家餐廳

// 兩個景點的直線距離（公里）：地球是圓的，所以用 Haversine 公式計算
function getDistance(a, b) {
	const toRad = (degree) => (degree * Math.PI) / 180
	const dLat = toRad(b.lat - a.lat)
	const dLon = toRad(b.lon - a.lon)
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2
	return 2 * 6371 * Math.asin(Math.sqrt(h))
}

// 列出所有排法，數字是第幾個景點（從 0 開始），例如 [0, 1] 有 [0, 1] 和 [1, 0] 兩種
function getOrders(indexes) {
	if (indexes.length === 1) return [indexes]
	return indexes.flatMap((first) => getOrders(indexes.filter((i) => i !== first)).map((rest) => [first, ...rest]))
}

// 先算好 1～5 站的排法：STOP_ORDERS[3] 是 3 站的 6 種，5 站有 120 種
const STOP_ORDERS = Array.from({ length: MAX_STOPS + 1 }, (_, count) => (count === 0 ? [] : getOrders([...Array(count).keys()])))

// 可不可以主動推薦：不用搭船（noTrip）、不是墓園類（noPick）、沒有公告、有介紹，當天有開放，也不用先預約
function canRecommend(spot) {
	if (spot.noTrip || spot.noPick || spot.notice || !spot.description) return false
	return !spot.booking && !isClosedToday(spot) && !spot.today?.mayBeClosed
}

// 能不能和目前的行程搭配：可以推薦、同類型不超過 2 站、一天只爬一次山，而且和每一站的距離不會太近
function canJoin(spot, stops) {
	if (!canRecommend(spot)) return false
	if (stops.filter((stop) => stop.type === spot.type).length >= MAX_SAME_TYPE) return false
	if (spot.hike && stops.some((stop) => stop.hike)) return false
	return stops.every((stop) => getDistance(stop, spot) >= MIN_GAP_KM)
}

// 時間最合適的排法：先讓最多站排在有開放的時段，其次讓使用者選的景點（chosen）當第一站
// 夜市和夜景只適合最後一站、爬山只適合早上，所以會自動排到對的位置；分數一樣的排法會有好幾種
// 回傳 goodCount（有幾站的時段合適）和 orders（最合適的排法）
function getBestOrders(stops, chosen) {
	// 先記下每個景點排在每一站適不適合，比較 120 種排法時就不用重複計算
	const good = stops.map((stop) => stops.map((_, index) => isGoodTime(stop, index, stops.length)))
	const plans = STOP_ORDERS[stops.length].map((order) => {
		const goodCount = order.filter((i, index) => good[i][index]).length
		return { order, goodCount, score: goodCount * 2 + (stops[order[0]] === chosen ? 1 : 0) }
	})
	const bestScore = Math.max(...plans.map(({ score }) => score))
	const best = plans.filter(({ score }) => score === bestScore)
	return { goodCount: best[0].goodCount, orders: best.map(({ order }) => order) }
}

// 加入這個景點後，它和原本合適的每一站是不是都排得進合適的時段
// 原本就排不進去的（例如使用者選了當天公休的景點）不列入計算
function canFitTime(spot, stops) {
	const list = [...stops, spot]
	const canFit = (stop) => list.some((_, index) => isGoodTime(stop, index, list.length))
	if (!canFit(spot)) return false
	// 只有一站時是用整個白天判斷，所以改看它在新的時段裡排不排得進去
	const goodCount = stops.length === 1 ? stops.filter(canFit).length : getBestOrders(stops).goodCount
	return getBestOrders(list).goodCount === goodCount + 1
}

// 找出可以加入的景點，並依推薦順序排好
// km 是離「最遠的那一站」多遠：和每一站都近，才不會繞遠路
function getCandidates(stops, allSpots) {
	const types = stops.map((stop) => stop.type)
	return allSpots
		.map((spot) => ({ spot, km: Math.max(...stops.map((stop) => getDistance(stop, spot))) }))
		.filter(({ spot, km }) => km <= MAX_KM && canJoin(spot, stops) && canFitTime(spot, stops))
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
function sortStops(stops, chosen) {
	const getTotalKm = (list) => list.slice(1).reduce((sum, stop, i) => sum + getDistance(list[i], stop), 0)
	return getBestOrders(stops, chosen).orders
		.map((order) => order.map((i) => stops[i]))
		.reduce((best, list) => (getTotalKm(list) < getTotalKm(best) ? list : best))
}

// 加一站：加入最推薦的景點，找不到就維持原樣
function addStop(stops, chosen, allSpots) {
	const next = getCandidates(stops, allSpots)[0]
	return next ? sortStops([...stops, next], chosen) : stops
}

// 換一個：換成推薦順序中的下一個，換到最後一個再從頭開始；沒有可以換的就維持原樣
function swapStop(stops, index, chosen, allSpots) {
	const others = stops.filter((stop, i) => i !== index)
	const candidates = getCandidates(others, allSpots)
	if (candidates.length === 0) return stops
	const nextIndex = (candidates.indexOf(stops[index]) + 1) % candidates.length
	return sortStops([...others, candidates[nextIndex]], chosen)
}

// 排一日遊：從使用者選的景點開始，一站一站加到上限
function planDayTrip(chosen, allSpots) {
	let stops = [chosen]
	for (let i = 1; i < MAX_STOPS; i++) stops = addStop(stops, chosen, allSpots)
	return stops
}

// 可以抽籤的景點：只從可以推薦的挑（當天公休的已經排除）
// 再避開夜市等只適合最後一站的，以及天氣不建議的；避開後一個都不剩時才放進來
function getDrawPool(list) {
	const pool = list.filter(canRecommend)
	const daytime = pool.filter((spot) => TIME_SLOTS[MAX_STOPS].slice(0, -1).some((slot, index) => isGoodTime(spot, index, MAX_STOPS)))
	const choices = daytime.length > 0 ? daytime : pool
	const suitable = choices.filter((spot) => !isBadWeather(spot))
	return suitable.length > 0 ? suitable : choices
}

// 開車的走法：從時間最合適的排法中，選總車程較短的
function planDriving(stops, chosen, { durations, distances, roadDistances }) {
	const { orders } = getBestOrders(stops, chosen)
	const plans = orders.map((order) => {
		// 把順序拆成一段一段，例如 [0, 2, 1] 會變成 0→2 和 2→1
		const legs = order.slice(1).map((to, i) => {
			const from = order[i]
			// 秒換成分鐘，不到 1 分鐘算 1 分鐘
			const minutes = Math.max(1, Math.round(durations[from][to] / 60))
			return { minutes, km: distances[from][to] / 1000 }
		})
		return {
			stops: order.map((i) => stops[i]),
			legs,
			totalMinutes: legs.reduce((sum, leg) => sum + leg.minutes, 0),
			farStops: stops.filter((stop, i) => roadDistances[i] > FAR_ROAD_M),
			isCompared: orders.length > 1, // 有比較過才能說「較省時」
		}
	})
	return plans.reduce((best, plan) => (plan.totalMinutes < best.totalMinutes ? plan : best))
}

// 找餐廳用的中心：第 2 站通常接近中午；第 2 站在爬山時改用第 3 站，沒有合適的就用第一站
function getLunchStop(stops) {
	const lunchStops = stops.slice(1, 3).filter((stop) => !isEvening(stop))
	return lunchStops.find((stop) => !stop.hike) || lunchStops[0] || stops[0]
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
