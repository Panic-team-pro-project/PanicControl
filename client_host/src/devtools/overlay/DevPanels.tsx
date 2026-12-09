import type { JSX, ReactNode } from 'react';
import LatencyPanel from '../latency/LatencyPanel';
import MessageLog from '../log/MessageLog';
import ControllerSimulator from '../simulator/ControllerSimulator';
import InPage from './InPage';
import type { DevTabId, PopOutWindow } from './overlay.types';

interface DevPanelsProps {
    tab: DevTabId;
    simulatorWindow: PopOutWindow;
    logWindow: PopOutWindow;
}

export default function DevPanels({
    tab,
    simulatorWindow,
    logWindow,
}: DevPanelsProps): JSX.Element {
    return (
        <div className="devtools-content">
            <TabPanel id="simulator" tab={tab}>
                <InPage
                    popOutWindow={simulatorWindow}
                    notice="Les manettes virtuelles sont ouvertes dans une fenêtre séparée."
                >
                    {(openButton) => <ControllerSimulator windowButton={openButton} />}
                </InPage>
            </TabPanel>
            <TabPanel id="log" tab={tab}>
                <InPage
                    popOutWindow={logWindow}
                    notice="Le journal est ouvert dans une fenêtre séparée."
                >
                    {(openButton) => <MessageLog windowButton={openButton} />}
                </InPage>
            </TabPanel>
            <TabPanel id="latency" tab={tab}>
                <LatencyPanel />
            </TabPanel>

            <p className="devtools-hint">Ctrl+Shift+D désactive le mode développeur.</p>
        </div>
    );
}

function TabPanel({
    id,
    tab,
    children,
}: {
    id: DevTabId;
    tab: DevTabId;
    children: ReactNode;
}): JSX.Element {
    return (
        <section
            id={`devtools-panel-${id}`}
            role="tabpanel"
            aria-labelledby={`devtools-tab-${id}`}
            hidden={tab !== id}
        >
            {children}
        </section>
    );
}
