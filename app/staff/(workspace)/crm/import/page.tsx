import { Download } from "lucide-react";
import { requireStaff } from "../../../../../src/staff/guard";
import { combinedHeader } from "../../../../../src/staff/company-import";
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
        description="Add members, non-members and prospects with their contacts."
        actions={
          <>
            <a className="workspace-button workspace-secondary" download href="/ITA-company-contacts.xlsx">
              <Download size={16} /> Excel template
            </a>
            <a
              className="workspace-button workspace-secondary"
              download="ITA-company-contacts.csv"
              href={"data:text/csv;charset=utf-8," + encodeURIComponent("\uFEFF" + combinedHeader + "\r\n")}
            >
              <Download size={16} /> CSV template
            </a>
          </>
        }
      />
      <RosterImporter />
    </>
  );
}
