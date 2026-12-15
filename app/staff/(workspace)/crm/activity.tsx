import type { Activity } from "../../../../src/staff/crm";
import "./activity.css";

export function ActivityHistory({ rows }: { rows: Activity[] }) {
  return (
    <ol className="company-history">
      {rows.map((a) => (
        <li key={a.revision}>
          <div>
            <strong>{a.kind}</strong>
            <span>{a.happened} CT</span>
          </div>
          {a.note && <p>{a.note}</p>}
          <small>
            {a.stage}
            {a.next_date && " · Next follow-up " + a.next_date}
          </small>
        </li>
      ))}
    </ol>
  );
}
