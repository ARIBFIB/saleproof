import PageHeader from "@/components/PageHeader";
import AdminUsers from "@/components/AdminUsers";

export default function AdminUsersPage() {
  return (
    <>
      <PageHeader title="Admin Users" desc="Manage admin accounts and roles." />
      <AdminUsers />
    </>
  );
}