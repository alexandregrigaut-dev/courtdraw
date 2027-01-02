// What a function answers when something on our side breaks: one sentence for
// the person, and the details in the log only.

const SORRY = 'Something went wrong on our side. Please try again.';

// For a handler that does not catch everything itself.
const guarded = (name, handler) => async (event, context) => {
  try {
    return await handler(event, context);
  } catch (err) {
    console.error(`${name} error:`, err);
    return { statusCode: 500, body: SORRY };
  }
};

module.exports = { SORRY, guarded };
