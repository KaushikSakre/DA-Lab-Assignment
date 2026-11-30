"""Data Science Jobs in India - Dash dashboard (Experiment 4), packaged for Vercel."""

import os                                # to build file paths
import pandas as pd                      # to load and filter the data
import plotly.graph_objects as go        # to draw the charts
from dash import Dash, dcc, html, Input, Output   # dashboard building blocks


# The CSV file sits next to this file
path = os.path.dirname(os.path.abspath(__file__))


df = pd.read_csv(os.path.join(path, 'cleaned_ds_jobs_india.csv'))

# Keep the five main roles (the mixed 'Other' group is left out)
df = df[df['Role'] != 'Other'].copy()

# Natural order for categories
ROLES  = ['Data / Business Analyst', 'Data Engineer', 'Data Scientist', 'Software Developer', 'ML / AI Engineer']
LEVELS = ['Fresher (0-1)', 'Junior (2-3)', 'Mid (4-6)', 'Senior (7+)']
CITIES = df['Main_City'].value_counts().head(10).index.tolist()     # top 10 cities for the filter

SKILLS = {'Needs_Python': 'Python', 'Needs_Sql': 'SQL', 'Needs_Machine_Learning': 'Machine Learning',
          'Needs_Excel': 'Excel', 'Needs_Power_Bi': 'Power BI', 'Needs_Tableau': 'Tableau', 'Needs_Aws': 'AWS'}

print('Rows:', len(df))
print('Top 10 cities:', CITIES)


ROLE_COLORS  = dict(zip(ROLES, ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4']))
LEVEL_COLORS = ['#86b6ef', '#3987e5', '#1c5cab', '#0d366b']      # light -> dark blue
BLUE = '#2a78d6'
TEXT, MUTED, GRID, SURFACE = '#0b0b0b', '#52514e', '#e8e7e3', '#fcfcfb'

def style(fig, title):
    # Common look for every chart: small title, light grid, no chart junk
    fig.update_layout(
        title=dict(text=title, x=0.02, font=dict(size=15, color=TEXT)),
        paper_bgcolor=SURFACE, plot_bgcolor=SURFACE,
        font=dict(family='Segoe UI, Arial, sans-serif', size=12, color=MUTED),
        margin=dict(l=10, r=20, t=45, b=10), height=330,
        showlegend=False, barcornerradius=4, bargap=0.35,
        hoverlabel=dict(bgcolor='white', font_size=12))
    fig.update_xaxes(gridcolor=GRID, zeroline=False, automargin=True)
    fig.update_yaxes(gridcolor=GRID, zeroline=False, automargin=True)
    return fig


def filter_data(cities, roles, levels):
    # Return only the rows that match the selected filters (empty selection = all)
    d = df
    if cities: d = d[d['Main_City'].isin(cities)]
    if roles:  d = d[d['Role'].isin(roles)]
    if levels: d = d[d['Experience_Level'].isin(levels)]
    return d

def kpis(d):
    if len(d) == 0:
        return ['0', '0', '–', '–', '–']
    skill_share = d[list(SKILLS)].mean()
    return [f"{len(d):,}",
            f"{d['Company'].nunique():,}",
            f"{d['Avg_Exp'].mean():.1f} yrs",
            f"{(d['Experience_Level'] == 'Fresher (0-1)').mean() * 100:.1f}%",
            f"{SKILLS[skill_share.idxmax()]} ({skill_share.max() * 100:.0f}%)"]

def hbar(values, labels, colors, title, fmt='{:,.0f}', hover='%{x:,} jobs'):
    # Horizontal bar chart with the value written at the end of each bar
    fig = go.Figure(go.Bar(x=values, y=labels, orientation='h', marker_color=colors,
                           text=[fmt.format(v) for v in values], textposition='outside',
                           cliponaxis=False, hovertemplate='%{y}<br>' + hover + '<extra></extra>'))
    fig.update_xaxes(range=[0, max(values, default=1) * 1.18])     # room for the value labels
    fig.update_yaxes(range=[len(values) - 0.5 - max(len(values), 5), len(values) - 0.5])   # keep bars thin and at the top
    return style(fig, title)

def chart_roles(d):
    counts = d['Role'].value_counts().reindex(ROLES).dropna().sort_values()
    return hbar(counts.values, counts.index, [ROLE_COLORS[r] for r in counts.index], 'Jobs by Role')

def chart_levels(d):
    counts = d['Experience_Level'].value_counts().reindex(LEVELS, fill_value=0)
    fig = go.Figure(go.Bar(x=counts.index, y=counts.values, marker_color=LEVEL_COLORS,
                           text=[f'{v:,}' for v in counts.values], textposition='outside', cliponaxis=False,
                           hovertemplate='%{x}<br>%{y:,} jobs<extra></extra>'))
    fig.update_yaxes(title='Jobs', range=[0, max(counts.max(), 1) * 1.15])
    return style(fig, 'Jobs by Experience Level')

def chart_cities(d):
    counts = d['Main_City'].value_counts().head(8).sort_values()
    return hbar(counts.values, counts.index, BLUE, 'Top Cities by Jobs')

def chart_skills(d):
    share = (d[list(SKILLS)].mean() * 100).rename(SKILLS).sort_values()
    fig = hbar(share.values, share.index, BLUE, 'Skill Demand (% of jobs asking for it)',
               fmt='{:.1f}%', hover='%{x:.1f}% of jobs')
    fig.update_xaxes(ticksuffix='%')
    return fig

def chart_experience(d):
    fig = go.Figure()
    for role in ROLES:
        vals = d.loc[d['Role'] == role, 'Avg_Exp']
        if len(vals):
            fig.add_trace(go.Box(y=vals, name=role.replace(' / ', ' /<br>') if '/' in role else role.replace(' ', '<br>', 1),
                                 marker_color=ROLE_COLORS[role], boxpoints=False, line_width=1.5))
    fig.update_xaxes(tickangle=0)
    fig.update_yaxes(title='Average experience (years)', range=[0, 16])
    return style(fig, 'Experience Required by Role')

def chart_companies(d):
    counts = d['Company'].value_counts().head(8).sort_values()
    return hbar(counts.values, counts.index, BLUE, 'Top Hiring Companies')


CARD = {'background': SURFACE, 'border': f'1px solid {GRID}', 'borderRadius': '10px', 'padding': '6px'}

def kpi_card(label, kpi_id):
    return html.Div([html.Div(label, style={'fontSize': '13px', 'color': MUTED}),
                     html.Div(id=kpi_id, style={'fontSize': '26px', 'fontWeight': '600', 'color': TEXT})],
                    style={**CARD, 'padding': '14px 18px', 'flex': '1', 'minWidth': '170px'})

def dropdown(label, comp_id, options):
    return html.Div([html.Label(label, style={'fontSize': '13px', 'color': MUTED}),
                     dcc.Dropdown(options, [], id=comp_id, multi=True, placeholder='All')],
                    style={'flex': '1', 'minWidth': '220px'})

def graph(graph_id):
    return html.Div(dcc.Graph(id=graph_id, config={'displayModeBar': False}), style=CARD)

app = Dash(__name__)
app.title = 'Data Science Jobs Dashboard'
app.index_string = app.index_string.replace('<head>', '<head><style>body{margin:0}</style>')

app.layout = html.Div(style={'fontFamily': 'Segoe UI, Arial, sans-serif', 'background': '#f3f2ef',
                             'padding': '20px 28px', 'minHeight': '100vh'}, children=[
    html.H2('Data Science Jobs in India – Dashboard', style={'margin': '0', 'color': TEXT}),
    html.Div('Naukri.com job postings · use the filters to explore', style={'color': MUTED, 'marginBottom': '16px'}),

    # Filter row
    html.Div([dropdown('City', 'f-city', CITIES),
              dropdown('Role', 'f-role', ROLES),
              dropdown('Experience Level', 'f-level', LEVELS)],
             style={'display': 'flex', 'gap': '16px', 'flexWrap': 'wrap', 'marginBottom': '16px'}),

    # KPI row
    html.Div([kpi_card('Total Jobs', 'k-jobs'), kpi_card('Companies Hiring', 'k-companies'),
              kpi_card('Average Experience', 'k-exp'), kpi_card('Fresher-friendly Jobs', 'k-fresher'),
              kpi_card('Most Wanted Skill', 'k-skill')],
             style={'display': 'flex', 'gap': '16px', 'flexWrap': 'wrap', 'marginBottom': '16px'}),

    # Charts: 2 rows x 3 columns
    html.Div([graph('g-roles'), graph('g-levels'), graph('g-cities'),
              graph('g-skills'), graph('g-exp'), graph('g-companies')],
             style={'display': 'grid', 'gridTemplateColumns': 'repeat(auto-fit, minmax(380px, 1fr))', 'gap': '16px'}),
])


@app.callback(
    [Output(k, 'children') for k in ['k-jobs', 'k-companies', 'k-exp', 'k-fresher', 'k-skill']] +
    [Output(g, 'figure') for g in ['g-roles', 'g-levels', 'g-cities', 'g-skills', 'g-exp', 'g-companies']],
    Input('f-city', 'value'), Input('f-role', 'value'), Input('f-level', 'value'))
def update_dashboard(cities, roles, levels):
    d = filter_data(cities, roles, levels)
    return kpis(d) + [chart_roles(d), chart_levels(d), chart_cities(d),
                      chart_skills(d), chart_experience(d), chart_companies(d)]


# Vercel looks for a WSGI app named `app`, so expose Dash's Flask server under that name
dash_app = app
app = dash_app.server

if __name__ == '__main__':
    dash_app.run(debug=False, port=8050)
