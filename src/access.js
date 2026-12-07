export async function hasModeratorRole(interaction, roleId) {
  if (!roleId || !interaction.inGuild()) return false;
  const roles = interaction.member?.roles;
  if (roles?.cache?.has(roleId) || (Array.isArray(roles) && roles.includes(roleId))) return true;
  try {
    // Interaction tokens expire after roughly three seconds. Prefer the cached
    // member and bound the fallback API request so a slow Discord response
    // cannot make showModal() fail with Unknown interaction.
    const fetchMember = interaction.guild.members.fetch({ user: interaction.user.id, force: false });
    const member = await Promise.race([
      fetchMember,
      new Promise((_, reject) => setTimeout(() => reject(new Error("role lookup timeout")), 1000))
    ]);
    return member.roles.cache.has(roleId);
  } catch (error) {
    console.error("Не удалось проверить роли модератора:", error.message);
    return false;
  }
}
