import PageHeader from "@/components/PageHeader";
import AdminUsers from "@/components/AdminUsers";
import PageAccess from "@/components/PageAccess";

export default function AdminUsersPage() {
  return (
    <>
      <PageHeader title="Admin Users" desc="Manage admin accounts and roles." />
      <AdminUsers />
      <PageAccess />
    </>
  );
}