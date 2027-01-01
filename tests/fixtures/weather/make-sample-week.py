import json, copy, sys
real = json.load(open(sys.argv[1]))
out = copy.deepcopy(real)
p = out['properties']
def bi(v): return {'en': v, 'fr': v}
def temp(cls, v): return {'unitType': bi('metric'), 'units': bi('C'), 'class': bi(cls), 'value': bi(v)}
def wind(speed, gust, d, bearing): return {'index': bi(1), 'rank': bi('major'), 'speed': {'unitType': bi('metric'), 'units': bi('km/h'), 'value': bi(speed)}, 'gust': {'unitType': bi('metric'), 'units': bi('km/h'), 'value': bi(gust)}, 'direction': bi(d), 'bearing': {'units': bi('degrees'), 'value': bi(bearing)}}
def word(n): return ('minus %d' % -n) if n < 0 else ('zero' if n == 0 else str(n))
def period(name, value, cls, t, abbr, icon, cloud, wc=None, w=None, snow=None):
    f = {
      'abbreviatedForecast': {'textSummary': bi(abbr), 'icon': {'format': 'gif', 'value': icon, 'url': 'https://weather.gc.ca/weathericons/%02d.gif' % icon}},
      'cloudPrecip': bi(cloud),
      'period': {'textForecastName': bi(name), 'value': bi(value)},
      'temperatures': {'textSummary': bi('%s %s.' % ('High' if cls == 'high' else 'Low', word(t))), 'temperature': [temp(cls, t)]},
      'relativeHumidity': {'units': bi('%'), 'value': bi(70)},
    }
    txt = cloud + ' ' + f['temperatures']['textSummary']['en']
    if w:
        f['winds'] = {'textSummary': bi('Wind %s %d km/h%s.' % (w[2].lower(), w[0], ' gusting to %d' % w[1] if w[1] else '')), 'periods': [wind(*w)]}
        txt = cloud + ' ' + f['winds']['textSummary']['en'] + ' ' + f['temperatures']['textSummary']['en']
    if wc is not None:
        f['windChill'] = {'textSummary': bi('Wind chill %s.' % word(wc)), 'calculated': bi(str(wc))}
        txt += ' ' + f['windChill']['textSummary']['en']
    if snow:
        f['precipitation'] = {'textSummary': bi('Amount %s cm.' % snow[1]), 'precipPeriods': [], 'accumulation': {'name': bi('snow'), 'amount': {'unitType': bi('metric'), 'units': bi('cm'), 'value': bi(snow[0])}}}
        txt = cloud + ' Amount %s cm. ' % snow[1] + txt[len(cloud) + 1:]
    f['textSummary'] = bi(txt)
    return f
P = [
  period('Today', 'Monday', 'high', -7, 'Cloudy', 10, 'Cloudy.', wc=-14, w=(20, 35, 'NW', 30)),
  period('Tonight', 'Monday night', 'low', -15, 'Cloudy periods', 32, 'Cloudy periods.', wc=-20),
  period('Tuesday', 'Tuesday', 'high', -12, 'Snow', 17, 'Snow. 70 percent chance of snow.', wc=-18, w=(15, 30, 'N', 2), snow=(4, '3 to 5')),
  period('Tuesday night', 'Tuesday night', 'low', -21, 'Clearing', 35, 'Clearing.', wc=-27),
  period('Wednesday', 'Wednesday', 'high', -15, 'Mainly sunny', 1, 'Mainly sunny.', wc=-24),
  period('Wednesday night', 'Wednesday night', 'low', -24, 'Clear', 30, 'Clear.', wc=-31),
  period('Thursday', 'Thursday', 'high', -9, 'Sunny', 0, 'Sunny.', w=(15, 0, 'W', 25)),
  period('Thursday night', 'Thursday night', 'low', -10, 'Clear', 30, 'Clear.'),
  period('Friday', 'Friday', 'high', 2, 'Sunny', 0, 'Sunny.', w=(30, 55, 'W', 27)),
  period('Friday night', 'Friday night', 'low', -6, 'A few clouds', 31, 'A few clouds.', w=(20, 0, 'W', 27)),
  period('Saturday', 'Saturday', 'high', 4, 'Mainly sunny', 1, 'Mainly sunny.', w=(25, 50, 'W', 27)),
  period('Saturday night', 'Saturday night', 'low', -9, 'Chance of flurries', 38, 'Cloudy with 40 percent chance of flurries.'),
  period('Sunday', 'Sunday', 'high', -1, 'Chance of flurries', 8, 'A mix of sun and cloud with 40 percent chance of flurries.'),
]
fg = p['forecastGroup']
fg['timestamp'] = bi('2027-01-11T11:00:00Z')
fg['forecasts'] = P
p['lastUpdated'] = '2027-01-11T11:32:00Z'
p['warnings'] = []
p['riseSet']['sunrise'] = bi('2027-01-11T15:36:00Z')
p['riseSet']['sunset'] = bi('2027-01-11T23:53:00Z')
# 24 hourly rows from 13Z Monday (7 am) to 12Z Tuesday (6 am).
hours = []
temps = [-12, -11, -10, -9, -8, -7, -7, -7, -8, -9, -10, -11, -12, -12, -13, -13, -14, -14, -14, -15, -15, -15, -15, -15]
for i, tc in enumerate(temps):
    h = copy.deepcopy(p['hourlyForecastGroup']['hourlyForecasts'][0])
    h['timestamp'] = '2027-01-11T%02d:00:00Z' % (13 + i) if 13 + i < 24 else '2027-01-12T%02d:00:00Z' % (13 + i - 24)
    night = i < 2 or i >= 11
    h['condition'] = bi('Cloudy periods' if night else 'Cloudy')
    h['iconCode'] = {'format': 'png', 'value': 32 if night else 10, 'url': ''}
    h['temperature']['value'] = bi(tc)
    h['windChill'] = {'unitType': bi('metric'), 'value': bi(tc - 6)}
    h['lop'] = {'category': bi('Nil'), 'units': bi('%'), 'value': bi(0)}
    hours.append(h)
p['hourlyForecastGroup'] = {'timestamp': '2027-01-11T11:00:00Z', 'hourlyForecasts': hours}
out['_note'] = 'SAMPLE data for tests and previews: the exact shape of the live api.weather.gc.ca citypageweather-realtime/items/ab-52 answer (real one saved next to it, 2027-01-01), with made-up values for Mon Jan 11 2027. Not a real forecast.'
json.dump(out, open(sys.argv[2], 'w'), indent=1, ensure_ascii=False)
