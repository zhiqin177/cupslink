// A silent sink. Web Audio performs the resampling and mono downmix.
class MonoPCM extends AudioWorkletProcessor {
  process(inputs){
    const channel=inputs[0]?.[0]
    if(channel?.length){
      const samples=new Int16Array(channel.length)
      for(let i=0;i<channel.length;i++)samples[i]=Math.round(Math.max(-1,Math.min(1,channel[i]))*32767)
      this.port.postMessage(samples,[samples.buffer])
    }
    return true
  }
}
registerProcessor('mono-pcm',MonoPCM)
