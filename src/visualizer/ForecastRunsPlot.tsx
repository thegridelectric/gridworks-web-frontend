import Plot, { type PlotParams } from "react-plotly.js";
import React, { useEffect, useState } from "react";
import { formatForDisplay, formatHourStartSForDisplay, type PlotConfig } from "./plot-configs";
import { PlotlyWrapper } from "./PlotlyWrapper";
import { generateDefaultPlotInfo, type TraceWithData } from "./DefaultVisualizerPlot";
import type { DateTime } from "luxon";
import type { ForecastRuns } from "./weather-api";


export interface ForecastRunsPlotParams {
    installationGNode: string,
    startDate: DateTime,
    endDate: DateTime,
    plotConfig: PlotConfig,
    plotParams: Partial<PlotParams>,
    showPoints: boolean,
    isDarkMode: boolean,
    /** The time axis zone: the house's tariff zone. */
    zone: string,
    /** The runs to draw for the house over the window; throws with the
     *  message to show when there are none to draw. */
    fetchRuns: (installationGNode: string, startDate: DateTime, endDate: DateTime) => Promise<ForecastRuns>,
    loadingLabel: string,
}

const RDBU_REV = [
    '#67001f',
    '#b2182b',
    '#d6604d',
    '#f4a582',
    '#fddbc7',
    '#f7f7f7',
    '#d1e5f0',
    '#92c5de',
    '#4393c3',
    '#2166ac',
    '#053061'
];

/** Every forecast run over the window, the newest in red and the older
 *  ones fading by age. */
export default function ForecastRunsPlot(props: ForecastRunsPlotParams) {


    const { startDate, endDate, installationGNode, fetchRuns } = props
    const [forecastRuns, setForecastRuns] = useState<ForecastRuns | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [plotError, setPlotError] = useState<string | null>(null);

    useEffect(() => {
        const fetchDataAsync = async () => {
            setIsLoading(true);
            setPlotError(null);
            setForecastRuns(null);
            try {
                setForecastRuns(await fetchRuns(installationGNode, startDate, endDate));
            } catch (error) {
                const message = error instanceof Error ? error.message : 'Unknown error';
                setPlotError(message);
            } finally {
                setIsLoading(false);
            }
        }
        fetchDataAsync();

    }, [installationGNode, startDate, endDate, fetchRuns])

    let content: React.ReactNode;
    if (forecastRuns) {
        const n = forecastRuns.runs.length;
        const tracesWithData: TraceWithData[] = forecastRuns.runs.map((run, idx) => ({
            seriesName: '',
            unit: forecastRuns.unit,
            xValues: run.sliceStartsS.map((s) => formatHourStartSForDisplay(s, props.zone)),
            yValues: run.values,
            trace: {
                dataSeriesName: '',
                lineShape: 'hv' as const,
                opacity: idx === n - 1 ? 1 : 0.2,
                color: idx === n - 1 ? 'red' : RDBU_REV[Math.floor((idx / n) * (RDBU_REV.length - 1))]
            }
        }));

        const { plotlyData, plotlyLayout } = generateDefaultPlotInfo({
            plotConfig: props.plotConfig,
            tracesWithData,
            showPoints: props.showPoints,
            isDarkMode: props.isDarkMode,
            formattedStartDate: formatForDisplay(startDate, props.zone),
            formattedEndDate: formatForDisplay(endDate, props.zone)
        });
        content = <Plot data={plotlyData} layout={plotlyLayout} {...props.plotParams} />

    } else if (isLoading) {
        content = <div className="loader" aria-label={props.loadingLabel} />;
    } else if (plotError) {
        content = <div className="alert alert-danger mt-3 mb-0" role="alert">{plotError}</div>
    }

    if (content) {
        return <PlotlyWrapper>{content}</PlotlyWrapper>
    }
}
