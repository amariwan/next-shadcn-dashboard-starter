const users = [
  { id: '1', name: 'Ada Lovelace' },
  { id: '2', name: 'Grace Hopper' }
];

export function UsersTable() {
  return (
    <div>
      <input />
      <div onClick={() => undefined}>
        <div>Name</div>
        <div>Role</div>
        {users.map((user: any) => (
          <div key={user.id}>{user.name}</div>
        ))}
      </div>
    </div>
  );
}
