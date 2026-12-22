"use client";

import dynamic from "next/dynamic";

// Times are drawn in the viewer's own time zone, so the calendar only renders in the browser.
const Calendar = dynamic(() => import("./CalendarView"), { ssr: false });

export default function ReleaseCalendar() {
  return <Calendar />;
}
