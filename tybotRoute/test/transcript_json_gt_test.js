var assert = require('assert');
const { TiledeskChatbotUtil } = require('../utils/TiledeskChatbotUtil');

describe('transcriptJSON with angle brackets in message text', function() {

    it('keeps "5 > 3?" in the user message', async () => {
        const transcript = "<user:Bob> is 5 > 3?\n<bot:Bot>yes, 5 > 3";
        const transcript_array = TiledeskChatbotUtil.transcriptJSON(transcript);
        assert(transcript_array.length === 2);
        assert(transcript_array[0].role === "user");
        assert(transcript_array[0].content === "is 5 > 3?");
        assert(transcript_array[1].role === "assistant");
        assert(transcript_array[1].content === "yes, 5 > 3");
    });

    it('keeps html tags in the message', async () => {
        const transcript = "<user:Bob> use <b>bold</b> text";
        const transcript_array = TiledeskChatbotUtil.transcriptJSON(transcript);
        assert(transcript_array.length === 1);
        assert(transcript_array[0].role === "user");
        assert(transcript_array[0].content === "use <b>bold</b> text");
    });

    it('keeps "a < b && c > d" in the message', async () => {
        const transcript = "<user:Bob> a < b && c > d";
        const transcript_array = TiledeskChatbotUtil.transcriptJSON(transcript);
        assert(transcript_array.length === 1);
        assert(transcript_array[0].role === "user");
        assert(transcript_array[0].content === "a < b && c > d");
    });

    it('still parses a standard multi-turn transcript', async () => {
        const transcript = "<bot:My bot Name> hello\nhow can I help?\n<user:John> hi\n\nthere\n<bot:My bot Name> bye";
        const transcript_array = TiledeskChatbotUtil.transcriptJSON(transcript);
        assert(transcript_array.length === 3);
        assert(transcript_array[0].role === "assistant");
        assert(transcript_array[0].content === "hello\nhow can I help?");
        assert(transcript_array[1].role === "user");
        assert(transcript_array[1].content === "hi\n\nthere");
        assert(transcript_array[2].role === "assistant");
        assert(transcript_array[2].content === "bye");
    });
});
