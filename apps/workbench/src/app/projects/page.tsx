import { readCollection } from "@/lib/store";
import type { ProjectItem } from "@/lib/types";
import { ProjectsClient } from "@/components/ProjectsClient";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const projects = await readCollection<ProjectItem[]>("projects");
  return <ProjectsClient initialProjects={projects} />;
}
