import { formatMessage } from "./messages.js";

function sendReply(interaction, payload) {
  return interaction.reply(formatMessage(payload));
}

function updateInteraction(interaction, payload) {
  return interaction.update(formatMessage(payload, { clearContent: true }));
}

function editInteraction(interaction, payload) {
  return interaction.editReply(formatMessage(payload, { clearContent: true }));
}


function isExpiredInteractionError(error) {
  return error?.code === 10062 || error?.code === 50083;
}