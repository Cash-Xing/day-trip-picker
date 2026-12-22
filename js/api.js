// 資料：負責用 Axios 讀取景點、餐廳和車程
async function getSpots() {
	const res = await axios.get('./data/spots.json')
	return res.data
}

// 餐廳：打開一日遊面板時才讀取，讀過就記著，不用每次重新下載
let restaurantCache = null

async function getRestaurants() {
	if (!restaurantCache) {
		const res = await axios.get('./data/restaurants.json')
		restaurantCache = res.data
	}
	return restaurantCache
}

// 查過的車程先記著，同一組景點就不用再問一次伺服器
const drivingCache = new Map()

// 車程：用 OSRM 一次查出任兩站之間的開車時間與距離，不需要金鑰
// durations[0][1] 是第 1 站開到第 2 站的秒數，distances 是公尺，roadDistances 是每一站離最近道路幾公尺
async function getDrivingTable(stops) {
	const points = stops.map((stop) => `${stop.lon},${stop.lat}`).join(';') // OSRM 規定經度在前
	if (drivingCache.has(points)) return drivingCache.get(points)

	const res = await axios.get(`https://router.project-osrm.org/table/v1/driving/${points}`, {
		params: { annotations: 'duration,distance' },
		timeout: 8000, // 超過 8 秒就當作失敗
	})
	const { durations, distances, sources } = res.data
	if (durations.flat().includes(null)) throw new Error('有景點開車到不了')
	const table = { durations, distances, roadDistances: sources.map((source) => source.distance) }
	drivingCache.set(points, table)
	return table
}
