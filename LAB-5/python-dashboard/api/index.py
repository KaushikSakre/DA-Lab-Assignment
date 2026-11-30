# %% Step 1 - Import libraries
import os                                    # to build file paths
from functools import lru_cache              # to reuse results already calculated
import pandas as pd                          # to load and summarise the data
import plotly.graph_objects as go            # to draw the animated charts
from plotly.subplots import make_subplots    # to place all charts on one screen
from dash import Dash, dcc, html, Input, Output, State, ctx   # dashboard building blocks

# %% Step 2 - Load and prepare the data
FOLDER = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else "python-dashboard/api"
data = pd.read_csv(os.path.join(FOLDER, "london_merged.csv"), parse_dates=["timestamp"])
data["month"] = data["timestamp"].dt.strftime("%Y-%m")
data["date"] = data["timestamp"].dt.date
data["hour"] = data["timestamp"].dt.hour
data["day_type"] = data["is_weekend"].map({0: "Weekday", 1: "Weekend"})
# The first and last months of the file are incomplete, so keep the 23 full months
data = data[data["month"].between("2015-02", "2016-12")]

DAYS = ["Weekday", "Weekend"]
MONTHS = sorted(data["month"].unique())
HOURS = list(range(24))
LABEL = {m: pd.to_datetime(m).strftime("%b %Y") for m in MONTHS}

# Monthly total rentals and average rentals per day, for each day type
monthly_total = data.pivot_table(index="month", columns="day_type", values="cnt", aggfunc="sum")
daily = data.groupby(["month", "day_type", "date"])["cnt"].sum()
monthly_daily = daily.groupby(["month", "day_type"]).mean().unstack()
# Sum and count per hour, used for the hourly averages (computed once, so the charts build quickly)
hourly = {key: group.groupby("hour")["cnt"].agg(["sum", "count"]).reindex(HOURS, fill_value=0)
          for key, group in data.groupby(["month", "day_type"])}
# The hourly points of every month, used by the scatter plot
points = {key: (group["t1"].tolist(), group["cnt"].tolist(), group["timestamp"].dt.strftime("%d-%H").tolist())
          for key, group in data.groupby(["month", "day_type"])}

# %% Step 3 - Colours and story chapters
COLOR = {"Weekday": "#b74920", "Weekend": "#00695d"}
INK, MUTED, GRID, PANEL = "#173c36", "#496461", "#d7e4df", "#fffefa"


def time_colour(hour):
    """Colour of a race bar by time of day: night, morning, afternoon, evening."""
    return ["#5b5ea6", "#b74920", "#9a7300", "#00695d"][hour // 6]


STORY = [
    ("2015-02", "daily", "Winter starting point",
     "In February 2015 an average weekday had about 21,700 rentals and a weekend day about 13,800. "
     "Weekdays peak at 08:00 and 17:00 to 18:00, while weekend riding builds around midday."),
    ("2015-07", "total", "Record weekday month",
     "July 2015 had 867,167 weekday rentals, the highest monthly total for either day type. It includes "
     "9 July, the busiest day (72,504 rentals), which coincided with a London Underground strike."),
    ("2015-08", "daily", "A second strike day",
     "6 August 2015, another Underground strike day, was the second busiest day (63,468 rentals). "
     "This month the average weekend day beat the average weekday."),
    ("2016-01", "daily", "Deep winter",
     "January 2016 weekend days averaged about 12,700 rentals. The scatter plot shifts towards colder "
     "temperatures and lower counts."),
    ("2016-07", "daily", "Weekends catch up",
     "In July 2016 weekdays (about 37,700 a day) and weekends (about 37,400) were almost level."),
    ("2016-12", "total", "Year on year",
     "From February to December, rentals rose from 9.19 million in 2015 to 9.55 million in 2016 "
     "(about 3.9% more). The seasonal rise and fall repeated in both years."),
]


# %% Step 4 - Values shown for one month
@lru_cache(maxsize=None)
def hour_means(month, days):
    """Average rentals in each of the 24 hours of a month, for a tuple of day types."""
    stats = sum(hourly[(month, d)] for d in days)
    return (stats["sum"] / stats["count"].where(stats["count"] > 0)).fillna(0).round(0)


# One fixed scale for all months, so that changes during animation are comparable
PEAK_HOUR = max(hour_means(m, (d,)).max() for m in MONTHS for d in DAYS)
PEAK_POINT = data["cnt"].max()


def month_traces(month, months, days, measure):
    """The traces that change from month to month, always in the same order.

    Plain dictionaries are used because Plotly handles them much faster than trace objects."""
    table = monthly_total if measure == "total" else monthly_daily
    shown = [m for m in months if m <= month]
    traces = []
    # Animated line chart: the line is revealed up to the current month
    for day in days:
        traces.append(dict(type="scatter", 
            x=[LABEL[m] for m in shown], y=table.loc[shown, day].round(0), mode="lines+markers",
            line=dict(color=COLOR[day], width=3), name=day, legendgroup=day,
            marker=dict(size=[0] * (len(shown) - 1) + [11], color=COLOR[day]),
            hovertemplate="%{x}<br>" + day + ": %{y:,.0f} rentals<extra></extra>"))
    # Animated bar chart: average rentals per day
    values = [monthly_daily.loc[month, d] for d in days]
    traces.append(dict(type="bar", 
        x=days, y=values, marker_color=[COLOR[d] for d in days], text=[f"{v:,.0f}" for v in values],
        textposition="outside", cliponaxis=False, showlegend=False,
        hovertemplate="%{x}: %{y:,.0f} rentals per day<extra></extra>"))
    # Bar chart race: bar number = hour, its position = rank, so bars overtake each other
    means = hour_means(month, tuple(days))
    rank = means.rank(ascending=False, method="first") - 1
    traces.append(dict(type="bar", 
        x=means, y=rank, orientation="h", width=0.8, ids=[str(h) for h in HOURS],
        marker_color=[time_colour(h) for h in HOURS], showlegend=False, textposition="outside",
        text=[f"<b>{h:02d}:00</b>  {means[h]:,.0f}" if rank[h] < 8 else "" for h in HOURS],
        customdata=[f"{h:02d}:00" for h in HOURS],
        hovertemplate="%{customdata}: %{x:,.0f} rentals<extra></extra>"))
    # Animated area chart: shape of the day
    for day in days:
        traces.append(dict(type="scatter", 
            x=HOURS, y=hour_means(month, (day,)), mode="lines", fill="tozeroy", name=day,
            legendgroup=day, showlegend=False, line=dict(color=COLOR[day], width=2.5),
            hovertemplate="%{x}:00<br>" + day + ": %{y:,.0f} rentals<extra></extra>"))
    # Animated scatter plot: one dot per observed hour
    for day in days:
        temperature, rentals, ids = points[(month, day)]
        traces.append(dict(type="scatter", 
            x=temperature, y=rentals, mode="markers", name=day, legendgroup=day, showlegend=False,
            ids=ids,
            marker=dict(color=COLOR[day], size=5, opacity=0.55),
            hovertemplate=day + "<br>%{x} °C<br>%{y:,.0f} rentals<extra></extra>"))
    # Animated heatmap: one row of coloured cells for each day type. The cells are equal-sized
    # bars, because bar colours change smoothly during animation (go.Heatmap turns blank).
    for row, day in enumerate(days):
        values = hour_means(month, (day,)).tolist()
        traces.append(dict(type="bar",
            x=HOURS, y=[0.92] * 24, base=[row + 0.04] * 24, width=0.94, offset=-0.47, showlegend=False,
            marker=dict(color=values, cmin=0, cmax=PEAK_HOUR, colorscale=[[0, "#e3efeb"], [1, "#00574d"]]),
            text=[f"{v:,.0f}" for v in values], textposition="inside", insidetextanchor="middle", textangle=0,
            textfont=dict(size=10, color=["white" if v > PEAK_HOUR * 0.45 else INK for v in values]),
            hovertemplate=day + " %{x}:00: %{text} rentals<extra></extra>"))
    return traces


# %% Step 5 - Build the animated figure (all six charts)
# Title of the race chart, with a colour key for the time of day
RACE_TITLE = "Busiest hours  " + "  ".join(
    f"<span style='color:{time_colour(hour)}'>● {name}</span>"
    for hour, name in [(0, "Night"), (6, "Morning"), (12, "Afternoon"), (18, "Evening")])


@lru_cache(maxsize=32)
def build_figure(day="All", year="All", measure="total", speed=1600, month=None):
    days = DAYS if day == "All" else [day]
    months = [m for m in MONTHS if year == "All" or m.startswith(year)]
    month = month if month in months else months[0]
    table = monthly_total if measure == "total" else monthly_daily
    trend_title = "Monthly rentals" if measure == "total" else "Average rentals per day, by month"

    fig = make_subplots(
        rows=3, cols=12, row_heights=[0.43, 0.39, 0.18], vertical_spacing=0.12, horizontal_spacing=0.025,
        specs=[
            [{"colspan": 6}, None, None, None, None, None, {"colspan": 2}, None, {"colspan": 4}, None, None, None],
            [{"colspan": 6}, None, None, None, None, None, {"colspan": 6}, None, None, None, None, None],
            [{"colspan": 12}, None, None, None, None, None, None, None, None, None, None, None],
        ],
        subplot_titles=[trend_title, "Rentals per day", RACE_TITLE,
                        "Shape of the day (by hour)", "Temperature (°C) and hourly rentals", "Hourly heatmap"])

    # Where each animated trace goes: (row, column)
    places = ([(1, 1)] * len(days) + [(1, 7), (1, 9)] + [(2, 1)] * len(days) + [(2, 7)] * len(days)
              + [(3, 1)] * len(days))
    for trace, (row, col) in zip(month_traces(month, months, days, measure), places):
        fig.add_trace(trace, row=row, col=col)
    animated = list(range(len(places)))

    # Static traces: faint full trend and numbered story markers
    for d in days:
        fig.add_trace(go.Scatter(
            x=[LABEL[m] for m in months], y=table.loc[months, d].round(0), mode="lines", opacity=0.2,
            line=dict(color=COLOR[d], width=1.5), showlegend=False, hoverinfo="skip"), row=1, col=1)
    top = table.loc[months, days].max().max()
    marks = [(i + 1, s) for i, s in enumerate(STORY) if s[0] in months]
    if marks:
        fig.add_trace(go.Scatter(
            x=[LABEL[s[0]] for _, s in marks], y=[top * 1.14] * len(marks), mode="markers+text",
            text=[str(n) for n, _ in marks], textfont=dict(size=10, color="#00695d"),
            marker=dict(size=17, color="white", line=dict(color="#00695d", width=1.2)),
            customdata=[s[2] for _, s in marks], showlegend=False,
            hovertemplate="%{customdata}<extra></extra>"), row=1, col=1)

    def heading(m):
        return dict(text=f"<b>{LABEL[m]}</b>", x=0.99, xanchor="right", y=0.985, font=dict(size=22, color="#00695d"))

    move = dict(frame=dict(duration=speed, redraw=True), mode="immediate",
                transition=dict(duration=int(speed * 0.9), easing="cubic-in-out"))
    jump = dict(frame=dict(duration=0, redraw=True), mode="immediate", transition=dict(duration=0))
    fig.update_layout(
        title=heading(month), paper_bgcolor=PANEL, plot_bgcolor=PANEL, font=dict(color=INK, size=11),
        margin=dict(l=55, r=15, t=70, b=75), bargap=0.25, hovermode="closest",
        legend=dict(orientation="h", x=0.0, y=1.11, font=dict(size=12)),
        updatemenus=[dict(
            type="buttons", direction="left", x=0, y=-0.075, xanchor="left", yanchor="top",
            showactive=False, bgcolor="#e0efe9", bordercolor="#00695d",
            buttons=[
                dict(label="▶ Play", method="animate", args=[None, dict(move, fromcurrent=True)]),
                dict(label="❚❚ Pause", method="animate", args=[[None], jump]),
                dict(label="⟲ Restart", method="animate", args=[months, dict(move, fromcurrent=False)]),
            ])],
        sliders=[dict(
            active=months.index(month), x=0.2, len=0.8, y=-0.045, yanchor="top",
            currentvalue=dict(visible=False), font=dict(size=9),
            steps=[dict(label=LABEL[m], method="animate", args=[[m], jump]) for m in months])])

    # Axes
    fig.update_xaxes(gridcolor=GRID, zeroline=False)
    fig.update_yaxes(gridcolor=GRID, zeroline=False)
    fig.update_xaxes(categoryorder="array", categoryarray=[LABEL[m] for m in months], nticks=6, row=1, col=1)
    fig.update_yaxes(range=[0, top * 1.24], row=1, col=1)
    fig.update_yaxes(range=[0, monthly_daily[days].max().max() * 1.18], showticklabels=False, row=1, col=7)
    fig.update_xaxes(range=[0, PEAK_HOUR * 1.4], showticklabels=False, showgrid=False, row=1, col=9)
    fig.update_yaxes(range=[7.5, -0.5], showticklabels=False, showgrid=False, row=1, col=9)
    fig.update_xaxes(range=[-0.3, 23.3], tickvals=[0, 4, 8, 12, 16, 20, 23], row=2, col=1)
    fig.update_yaxes(range=[0, PEAK_HOUR * 1.08], row=2, col=1)
    fig.update_xaxes(range=[data["t1"].min() - 2, data["t1"].max() + 2], row=2, col=7)
    fig.update_yaxes(range=[-200, PEAK_POINT * 1.04], row=2, col=7)
    fig.update_xaxes(showgrid=False, range=[-0.5, 23.5], tickvals=HOURS,
                     ticktext=[f"{h:02d}" for h in HOURS], row=3, col=1)
    fig.update_yaxes(showgrid=False, range=[len(days), 0], tickvals=[i + 0.5 for i in range(len(days))],
                     ticktext=days, row=3, col=1)
    fig.update_annotations(font=dict(size=13, color=INK))

    # One animation frame for every month
    figure = fig.to_dict()
    figure["frames"] = [dict(name=m, data=month_traces(m, months, days, measure), traces=animated,
                             layout=dict(title=heading(m))) for m in months]
    return figure


# %% Step 6 - Dashboard layout
dash_app = Dash(__name__, title="London Bike Sharing - Experiment 5",
                meta_tags=[{"name": "viewport", "content": "width=device-width, initial-scale=1"}])
CARD = {"background": PANEL, "border": "1px solid #ccdcd3", "borderRadius": "10px", "padding": "6px 12px"}
BUTTON = {"border": "1px solid #00695d", "background": "#e0efe9", "color": INK, "borderRadius": "6px",
          "padding": "5px 12px", "cursor": "pointer", "fontWeight": "bold"}


def dropdown(label, name, options, value):
    return html.Div([
        html.Span(label, style={"color": MUTED}),
        dcc.Dropdown(id=name, options=options, value=value, clearable=False, searchable=False,
                     style={"width": "150px"}),
    ], style={"display": "flex", "alignItems": "center", "gap": "6px"})


dash_app.layout = html.Div([
    html.Div([
        html.Div([html.Div("EXPERIMENT 5", style={"fontSize": "10px", "color": "#00695d", "fontWeight": "bold"}),
                  html.H1("London Bike Sharing", style={"margin": 0, "fontSize": "22px", "fontFamily": "Georgia, serif"})],
                 style={"marginRight": "auto"}),
        dropdown("Day type", "day", ["All"] + DAYS, "All"),
        dropdown("Year", "year", ["All", "2015", "2016"], "All"),
        dropdown("Trend", "measure", [{"label": "Monthly total", "value": "total"},
                                      {"label": "Average per day", "value": "daily"}], "total"),
        dropdown("Speed", "speed", [{"label": "0.5×", "value": 3200}, {"label": "1×", "value": 1600},
                                    {"label": "2×", "value": 800}], 1600),
    ], style=dict(CARD, display="flex", flexWrap="wrap", alignItems="center", gap="16px")),
    html.Div([
        html.Button("‹ Back", id="back", style=BUTTON),
        html.Button("Next story ›", id="next", style=BUTTON),
        html.Div(id="story", style={"flex": "1", "minWidth": "260px"}),
    ], style=dict(CARD, display="flex", flexWrap="wrap", alignItems="center", gap="10px")),
    dcc.Store(id="step", data=0),
    # A spinner is shown while the figure is being rebuilt
    dcc.Loading(html.Div(id="charts", style=dict(CARD, padding="0", overflowX="auto")), type="circle",
                color="#00695d", delay_show=300, overlay_style={"visibility": "visible", "opacity": 0.5}),
], style={"display": "flex", "flexDirection": "column", "gap": "8px", "padding": "8px",
          "background": "#eef5f0", "color": INK, "fontFamily": "system-ui, sans-serif", "fontSize": "14px"})


# %% Step 7 - Callback: filters and story buttons update the dashboard
@dash_app.callback(
    Output("step", "data"), Output("day", "value"), Output("year", "value"), Output("measure", "value"),
    Output("charts", "children"), Output("story", "children"), Output("back", "disabled"), Output("next", "disabled"),
    Input("day", "value"), Input("year", "value"), Input("measure", "value"), Input("speed", "value"),
    Input("back", "n_clicks"), Input("next", "n_clicks"), State("step", "data"))
def update(day, year, measure, speed, back, next_, step):
    month = None
    if ctx.triggered_id in ("back", "next"):
        step = min(len(STORY) - 1, max(0, step + (1 if ctx.triggered_id == "next" else -1)))
        month, measure = STORY[step][0], STORY[step][1]
        day, year = "All", "All"
    elif ctx.triggered_id is None:          # first load starts at chapter 1
        month, measure = STORY[0][0], STORY[0][1]
    figure = build_figure(day, year, measure, speed, month)
    # A new key makes Dash draw a fresh graph, so old animation frames are not reused
    graph = dcc.Graph(
        figure=figure, config={"displayModeBar": False, "responsive": True},
        style={"height": "calc(100vh - 178px)", "minHeight": "540px", "minWidth": "1050px"})
    chart_key = f"{day}-{year}-{measure}-{speed}-{step}"
    title, text = STORY[step][2], STORY[step][3]
    story = [html.B(f"{step + 1}/{len(STORY)}  {title}. "), html.Span(text, style={"color": MUTED})]
    return (step, day, year, measure, html.Div(graph, key=chart_key), story,
            step == 0, step == len(STORY) - 1)


# %% Step 8 - Run the dashboard
# Vercel looks for a WSGI app named `app`, so expose Dash's Flask server under that name
app = dash_app.server

if __name__ == "__main__" and "ipykernel" not in __import__("sys").modules:
    dash_app.run(debug=False, port=8050)
