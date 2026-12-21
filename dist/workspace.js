// One ephemeral repository per tab. UI indices are local to this repository.
function createWorkspace() {
  const items = [{name:'Demo store', type:'Simulator', rows:null}]
  let active = 0

  function get(index) {
    if (!Number.isInteger(index) || !items[index]) throw RangeError('Unknown source')
    return items[index]
  }

  return {
    get active() { return active },
    get sources() { return items.slice() },
    select(index) {
      get(index)
      active = index
    },
    add(source) {
      if (source.type !== 'CSV' || !source.rows?.length) throw Error('Expected CSV orders')
      let name = source.name
      let suffix = 1
      while (items.some(item => item.name === name)) name = source.name+' ('+(++suffix)+')'
      items.push({...source, name})
      return items.length-1
    },
    remove(index) {
      get(index)
      if (index === 0) throw Error('The simulator is built in')
      items.splice(index,1)
      if (active === index) active = 0
      else if (active > index) active--
    }
  }
}
if (typeof module !== 'undefined') module.exports = {createWorkspace}
