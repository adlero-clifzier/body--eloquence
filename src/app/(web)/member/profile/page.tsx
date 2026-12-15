export default function ProfilePage() {
  return (
    <div className="p-6 md:p-10">
      <div className="mb-8">
        <p className="text-sm font-medium text-[#510087]">ACCOUNT SETTINGS</p>

        <h1 className="mt-2 text-3xl font-bold text-gray-900">Edit Profile</h1>

        <p className="mt-2 text-gray-500">
          Manage your personal information and account details.
        </p>
      </div>

      <div className="max-w-2xl rounded-2xl border border-purple-100 bg-white p-6 shadow-sm">
        <p className="text-sm text-gray-500">
          Your profile editing form will appear here.
        </p>
      </div>
    </div>
  );
}
