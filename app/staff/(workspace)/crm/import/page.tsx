import { Download } from "lucide-react";
import { requireStaff } from "../../../../../src/staff/guard";
import { csvHeader } from "../../../../../src/staff/company-import";
import { Back, PageHeader } from "../../components";
import { RosterImporter } from "./roster-importer";
import "./import.css";

export default async function ImportPage() {
  await requireStaff();
  return (
    <>
      <Back href="/staff/crm">Companies</Back>
      <PageHeader
        title="Import companies"
        description="Add members, non-members and prospects to the CRM."
        actions={
          <a
            className="workspace-button workspace-secondary"
            download="ITA-company-template.csv"
            href={"data:text/csv;charset=utf-8," + encodeURIComponent("\uFEFF" + csvHeader + "\r\n")}
          >
            <Download size={16} /> Download CSV template
          </a>
        }
      />
      <RosterImporter />
    </>
  );
}
