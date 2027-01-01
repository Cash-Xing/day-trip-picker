// 資料：負責用 Axios 讀取景點、餐廳、車程和天氣，並用 localStorage 儲存行程
// 資料檔後面的 ?v=5 是版本號，更新資料時要和 index.html 的數字一起加 1
async function getSpots() {
	const res = await axios.get('./data/spots.json?v=5')
	return res.data
}

// 餐廳：打開一日遊面板時才讀取，讀過就記著，不用每次重新下載
let restaurantCache = null

async function getRestaurants() {
	if (!restaurantCache) {
		const res = await axios.get('./data/restaurants.json?v=5')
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

const WEATHER_KEY = 'weather' // 天氣存在 localStorage 的名稱
const WEATHER_MAX_AGE = 3 * 60 * 60 * 1000 // 天氣暫存 3 小時，過期才重新查

// 讀取暫存的天氣：過期、跨日或內容壞掉都當作沒有
function readWeatherCache() {
	try {
		const cache = JSON.parse(localStorage.getItem(WEATHER_KEY))
		const isFresh = Date.now() - cache.savedAt < WEATHER_MAX_AGE && cache.forecast.dates[0] === getDateText(0)
		return isFresh ? cache.forecast : null
	} catch {
		return null
	}
}

// 天氣：用 Open-Meteo 一次查出每個鄉鎮市區 7 天的預報，不需要金鑰
// 回傳 { dates: ['2026-12-23', …], towns: { 基隆市中正區: { rain: [降雨機率…], temp: [最高溫…] } } }
async function getForecast(spots) {
	const cached = readWeatherCache()
	if (cached) return cached

	// 依鄉鎮市區分組，用該區所有景點的平均位置當作查詢地點
	const groups = {}
	spots.forEach((spot) => {
		const name = getTownName(spot)
		groups[name] ??= []
		groups[name].push(spot)
	})
	const names = Object.keys(groups)
	const average = (list, field) => (list.reduce((sum, spot) => sum + spot[field], 0) / list.length).toFixed(3)

	const res = await axios.get('https://api.open-meteo.com/v1/forecast', {
		params: {
			latitude: names.map((name) => average(groups[name], 'lat')).join(','),
			longitude: names.map((name) => average(groups[name], 'lon')).join(','),
			daily: 'temperature_2m_max,precipitation_probability_max',
			timezone: 'Asia/Taipei',
			forecast_days: FORECAST_DAYS,
		},
		timeout: 10000, // 超過 10 秒就當作失敗
	})

	// 回傳的順序和查詢的地點相同，所以用同一個 i 對應
	const towns = {}
	names.forEach((name, i) => {
		const { daily } = res.data[i]
		towns[name] = { rain: daily.precipitation_probability_max, temp: daily.temperature_2m_max }
	})
	const forecast = { dates: res.data[0].daily.time, towns }

	try {
		localStorage.setItem(WEATHER_KEY, JSON.stringify({ savedAt: Date.now(), forecast }))
	} catch (err) {
		console.warn('天氣無法暫存，下次會重新查詢', err) // 不影響這次使用
	}
	return forecast
}

const TRIPS_KEY = 'trips' // 我的行程存在 localStorage 的名稱

// 我的行程：每次都重新讀取，同時開兩個分頁時才不會互相蓋掉；內容壞掉時當作沒有行程
function getTrips() {
	try {
		const trips = JSON.parse(localStorage.getItem(TRIPS_KEY))
		return trips.filter((trip) => Array.isArray(trip?.stops) && trip.stops.length > 0) // 略過格式不對的
	} catch {
		return []
	}
}

// 存不進去時（例如空間已滿）會丟出錯誤，由 events/my-trips.js 顯示提示
function saveTrips(trips) {
	localStorage.setItem(TRIPS_KEY, JSON.stringify(trips))
}
