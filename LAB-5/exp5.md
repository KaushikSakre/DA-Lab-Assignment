# Experiment 5

## Aim

Design and implement interactive dashboards that reveal changes over time through animated charts, filters, and data storytelling.

| Project | Dataset | Coverage |
| --- | --- | --- |
| [London Bike Sharing](london-bike-sharing/index.html) | [London Bike Sharing](https://www.kaggle.com/datasets/hmavrodiev/london-bike-sharing-dataset) | 23 full months, February 2015 to December 2016 |
| [PJM Energy Demand](pjm-energy-demand/index.html) | [Hourly Energy Consumption](https://www.kaggle.com/datasets/robikscube/hourly-energy-consumption) | 91 full months, January 2011 to July 2018, across AEP, COMED, and Dayton |

The [London Bike Sharing Python notebook](london-bike-sharing/London_Bike_Sharing.ipynb) walks through the data preparation and all four charts. The original Kaggle ZIP is included beside the notebook.

## Python dashboard (submission version)

The London experiment is built in Python with pandas, Plotly and Dash:

- [Lab5_Animated_Dashboard.ipynb](Lab5_Animated_Dashboard.ipynb) runs it step by step.
- [python-dashboard/api/index.py](python-dashboard/api/index.py) is the web app. Run `python index.py` from that folder and open http://127.0.0.1:8050.

It has six animated charts, Play, Pause and Restart controls, Day type, Year, Trend and Speed filters, and a six-chapter story. The sections below describe the earlier browser versions.

## Chart choices and uses

### London Bike Sharing

| Chart | Why use it? | What can you learn? |
| --- | --- | --- |
| L1 · Animated monthly line chart | Connected points preserve the order of the months and reveal changes as playback advances. | When did weekday and weekend rentals rise, fall, or peak? |
| L5 · Bar chart race | Ranked bars reorder as months change. | Which hours of the day lead, and when does the order change? |
| L6 · Animated area chart | A 24-hour curve that reshapes between months shows the daily pattern. | How do commute peaks and the weekend midday hump change by season? |
| L2 · Grouped bar chart | Bars share a zero baseline. Dividing each rental total by its observed day count makes weekday and weekend volumes comparable per day. | Which day type had more average rentals per day in the selected month? |
| L3 · Hour × day-type heatmap | Color reveals high-ridership hours across the two day types, and cell labels show the average counts. | Do weekday commute peaks differ from the busiest weekend hours? |
| L4 · Temperature vs. rentals scatter plot | Each point retains a pair of observed hourly values, and color identifies day type. | How does hourly rental volume vary with air temperature? Where do high and low rental counts overlap? |

### PJM Energy Demand

| Chart | Why use it? | What can you learn? |
| --- | --- | --- |
| P1 · Animated multi-line chart | All regions share an MW scale and timeline. | Do regions rise and fall together? When does each region peak? |
| P3 · Year × month heatmap | Aligning the same calendar months across years makes recurring high and low demand months easy to spot. | Is demand typically highest in summer, winter, or both? |
| P4 · Year-over-year line chart | Overlaying years on a January–December axis makes it easy to compare seasonal patterns. | Was the highlighted year above or below other years in the same months? |
| P5 · Box plots by hour | Each box shows the middle half of readings, with a median line and whiskers spanning the observed minimum and maximum. | Which hours have higher typical demand? Which have the widest spread? |

## Procedure

1. Open either project's `index.html` in a browser. Keep the HTML and its two JavaScript files together. Both projects run offline with bundled data.
2. Follow the six-chapter guided story with **Next**, or play the timeline and move the month slider. Filter by day type or region and by year, change the playback speed, and, in PJM, use the first, peak, or latest month buttons. On a laptop screen the London dashboard shows all six charts at once. Hover a chart to read values, and click a month on the trend chart (or a PJM heatmap cell) to open it. London can also switch the trend between monthly totals and daily averages.
3. In London, the bar chart, heatmap, and scatter plot follow the selected month and day type. In PJM, choose a region for the detailed charts. The heatmap outlines the selected month, the seasonal chart highlights its year, and the box plots show its hourly distribution.
4. To reproduce London's aggregation in Python, run the notebook with the included Kaggle ZIP.

## Method and results

- London sums hourly counts for the monthly trend, divides by distinct observed dates for the daily-average bars, and averages hourly readings for the heatmap. The scatter plot uses actual air temperature and rental counts. Weekday rental volume peaked at **867,167 in July 2015**.
- PJM averages reported hourly demand in MW for the monthly charts. Its box plots group observations by hour of day within the selected month and calculate quartiles using linear interpolation. AEP had the highest regional monthly mean at **18,449.3 MW in January 2014**.
- Heatmap colors and the scatter and box-plot axes stay fixed across months, so changes during playback are comparable.
- The two busiest London days, 9 July and 6 August 2015, coincided with London Underground strikes. Weather and strike explanations in the stories are context from outside the datasets.
- Both dashboards exclude partial months at dataset boundaries. PJM uses the overlapping calendar-month window of the selected regions.

## London dataset attribution

Powered by TfL Open Data. Contains OS data © Crown copyright and database rights 2016. Geomni UK Map data © and database rights 2019. [Dataset and license](https://www.kaggle.com/datasets/hmavrodiev/london-bike-sharing-dataset).
